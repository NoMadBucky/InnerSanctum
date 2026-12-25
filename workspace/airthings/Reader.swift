import AppKit
import CoreBluetooth

// One bounded, read-only connection. Launch Services gives this small app
// its own Bluetooth permission, separate from the terminal and web server.
@main
final class Reader: NSObject, CBCentralManagerDelegate, CBPeripheralDelegate {
    private let service = CBUUID(string: "b42e1c08-ade7-11e4-89d3-123b93f75cba")
    private let measurements = CBUUID(string: "b42e2a68-ade7-11e4-89d3-123b93f75cba")
    private var radio: CBCentralManager!
    private var expected: String?
    private var found: [UUID: (CBPeripheral, WavePlus)] = [:]
    private var target: CBPeripheral?
    private var scanning = false

    static func main() {
        let reader = Reader()
        switch Array(CommandLine.arguments.dropFirst()) {
        case ["setup"]:
            _ = NSApplication.shared
            DispatchQueue.main.asyncAfter(deadline: .now() + 180) { reader.fail("timeout") }
        case ["read"]:
            // Only the interactive installer may request Bluetooth permission.
            guard CBCentralManager.authorization == .allowedAlways else { reader.fail("permission") }
            guard let input = try? FileHandle.standardInput.read(upToCount: 1024),
                  let config = try? JSONDecoder().decode([String: String].self, from: input),
                  let key = config["binding"], key.count == 64, key.allSatisfy(\.isHexDigit)
            else { reader.fail("binding") }
            reader.expected = key
            DispatchQueue.main.asyncAfter(deadline: .now() + 25) { reader.fail("timeout") }
        default: reader.fail("mode")
        }
        reader.radio = CBCentralManager(delegate: reader, queue: .main,
                                       options: [CBCentralManagerOptionShowPowerAlertKey: false])
        withExtendedLifetime(reader) { RunLoop.main.run() }
    }

    private func finish(_ object: [String: String]) -> Never {
        if scanning { radio.stopScan() }
        if let target { radio.cancelPeripheralConnection(target) }
        if let data = try? JSONEncoder().encode(object) { FileHandle.standardOutput.write(data) }
        exit(0)
    }

    private func fail(_ reason: String) -> Never { finish(["error": reason]) }

    func centralManagerDidUpdateState(_ central: CBCentralManager) {
        switch central.state {
        case .poweredOn:
            guard !scanning, target == nil else { return }
            scanning = true
            // Some firmware advertises only the manufacturer record.
            central.scanForPeripherals(withServices: nil)
            DispatchQueue.main.asyncAfter(deadline: .now() + 12) {
                guard self.scanning else { return }
                central.stopScan()
                self.scanning = false
                guard self.expected == nil, !self.found.isEmpty else { self.fail("missing") }
                self.choose()
            }
        case .unauthorized: fail("permission")
        case .poweredOff, .unsupported: fail("bluetooth")
        default: break
        }
    }

    func centralManager(_ central: CBCentralManager, didDiscover peripheral: CBPeripheral,
                        advertisementData: [String: Any], rssi RSSI: NSNumber) {
        guard scanning, let data = advertisementData[CBAdvertisementDataManufacturerDataKey] as? Data,
              let wave = WavePlus(data, identifier: peripheral.identifier) else { return }
        if let expected {
            if wave.binding == expected { read(peripheral) }
        } else {
            found[peripheral.identifier] = (peripheral, wave)
        }
    }

    private func choose() {
        let devices = found.values.sorted { $0.1.serial < $1.1.serial }
        guard Set(devices.map { $0.1.serial }).count == devices.count else { fail("ambiguous") }
        let alert = NSAlert()
        alert.messageText = "Connect your Airthings Wave Plus?"
        alert.informativeText = "Match this number with the Airthings app or the back of the monitor. Inner Sanctum will read it over Bluetooth every five minutes and keep seven days of readings privately on this Mac."
        let menu = NSPopUpButton(frame: NSRect(x: 0, y: 0, width: 260, height: 28))
        for (_, wave) in devices { menu.addItem(withTitle: "Wave Plus · \(wave.serial)") }
        alert.accessoryView = menu
        alert.addButton(withTitle: "Connect")
        alert.addButton(withTitle: "Cancel")
        NSApp.activate()
        let timer = Timer(timeInterval: 120, repeats: false) { _ in NSApp.abortModal() }
        RunLoop.main.add(timer, forMode: .modalPanel)
        guard alert.runModal() == .alertFirstButtonReturn,
              devices.indices.contains(menu.indexOfSelectedItem) else { fail("cancelled") }
        timer.invalidate()
        let (peripheral, wave) = devices[menu.indexOfSelectedItem]
        expected = wave.binding
        read(peripheral)
    }

    private func read(_ peripheral: CBPeripheral) {
        if scanning { radio.stopScan() }
        scanning = false
        found.removeAll()
        target = peripheral
        peripheral.delegate = self
        radio.connect(peripheral)
        DispatchQueue.main.asyncAfter(deadline: .now() + 12) { self.fail("timeout") }
    }

    func centralManager(_ central: CBCentralManager, didConnect peripheral: CBPeripheral) {
        guard peripheral === target else { fail("binding") }
        peripheral.discoverServices([service])
    }

    func centralManager(_ central: CBCentralManager, didFailToConnect peripheral: CBPeripheral, error: Error?) {
        fail("connection")
    }

    func centralManager(_ central: CBCentralManager, didDisconnectPeripheral peripheral: CBPeripheral, error: Error?) {
        fail("connection")
    }

    func peripheral(_ peripheral: CBPeripheral, didDiscoverServices error: Error?) {
        guard peripheral === target, error == nil,
              let wave = peripheral.services?.first(where: { $0.uuid == service }) else { fail("service") }
        peripheral.discoverCharacteristics([measurements], for: wave)
    }

    func peripheral(_ peripheral: CBPeripheral, didDiscoverCharacteristicsFor source: CBService, error: Error?) {
        guard peripheral === target, error == nil, source.uuid == service,
              let value = source.characteristics?.first(where: { $0.uuid == measurements }),
              value.properties.contains(.read) else { fail("service") }
        peripheral.readValue(for: value)
    }

    func peripheral(_ peripheral: CBPeripheral, didUpdateValueFor item: CBCharacteristic, error: Error?) {
        guard peripheral === target, error == nil, item.uuid == measurements, let expected,
              let data = item.value, [16, 20].contains(data.count), data.first == 1 else { fail("format") }
        finish(["binding": expected, "frame": data.base64EncodedString()])
    }
}
