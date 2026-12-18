import Foundation
import LibSignalClient

/// Each simulated phone owns an independent in-memory identity, prekeys and sessions.
/// The lab passes a public prekey bundle directly between the phones at first send.
public final class LabDevice {
    private let store = InMemorySignalProtocolStore()
    private let context = NullContext()
    private let address: ProtocolAddress
    private var nextID: UInt32 = 1
    public let id = UUID().uuidString.lowercased()

    public init() throws {
        address = try ProtocolAddress(name: id, deviceId: 1)
    }

    public func identity() throws -> Data {
        try Data(store.identityKeyPair(context: context).identityKey.serialize())
    }

    public func trust(_ peer: LabDevice) throws {
        let key = try peer.store.identityKeyPair(context: context).identityKey
        _ = try store.saveIdentity(key, for: peer.address, context: context)
    }

    private func issueBundle() throws -> PreKeyBundle {
        let index = nextID
        nextID += 1
        let time = UInt64(Date.now.timeIntervalSince1970 * 1000)
        let identity = try store.identityKeyPair(context: context)
        let oneTime = PrivateKey.generate()
        let signed = PrivateKey.generate()
        let kem = KEMKeyPair.generate()
        let signature = identity.privateKey.generateSignature(message: signed.publicKey.serialize())
        let kemSignature = identity.privateKey.generateSignature(message: kem.publicKey.serialize())
        try store.storePreKey(PreKeyRecord(id: index, privateKey: oneTime), id: index, context: context)
        let signedRecord = try SignedPreKeyRecord(id: index, timestamp: time, privateKey: signed, signature: signature)
        try store.storeSignedPreKey(signedRecord, id: index, context: context)
        let kemRecord = try KyberPreKeyRecord(id: index, timestamp: time, keyPair: kem, signature: kemSignature)
        try store.storeKyberPreKey(kemRecord, id: index, context: context)
        return try PreKeyBundle(
            registrationId: store.localRegistrationId(context: context), deviceId: 1,
            prekeyId: index, prekey: oneTime.publicKey, signedPrekeyId: index, signedPrekey: signed.publicKey,
            signedPrekeySignature: signature, identity: identity.identityKey, kyberPrekeyId: index,
            kyberPrekey: kem.publicKey, kyberPrekeySignature: kemSignature
        )
    }

    public func encrypt(_ bytes: Data, for peer: LabDevice) throws -> (ciphertext: Data, preKey: Bool) {
        if try store.loadSession(for: peer.address, context: context)?.hasCurrentState != true {
            try processPreKeyBundle(peer.issueBundle(), for: peer.address, ourAddress: address,
                                    sessionStore: store, identityStore: store, context: context)
        }
        let sealed = try signalEncrypt(message: bytes, for: peer.address, localAddress: address,
                                       sessionStore: store, identityStore: store, context: context)
        return (Data(sealed.serialize()), sealed.messageType == .preKey)
    }

    public func decrypt(_ ciphertext: Data, preKey: Bool, from peer: LabDevice) throws -> Data {
        if preKey {
            return try signalDecryptPreKey(message: PreKeySignalMessage(bytes: ciphertext), from: peer.address,
                                           localAddress: address, sessionStore: store, identityStore: store,
                                           preKeyStore: store, signedPreKeyStore: store, kyberPreKeyStore: store,
                                           context: context)
        }
        return try signalDecrypt(message: SignalMessage(bytes: ciphertext), from: peer.address, to: address,
                                 sessionStore: store, identityStore: store, context: context)
    }
}
