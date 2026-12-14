import SwiftUI
import WebKit

/// Only the expanded result owns a lookup and a player.
struct TrailerPanel: View {
    let movieID: Int
    let credentials: Credentials?
    @State private var response: Result<[MoviePreview], Error>?
    @State private var attempt = 0
    @State private var index = 0

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            switch response {
            case nil:
                ProgressView("Finding a trailer…")
            case .failure(let error):
                Text(error.localizedDescription).font(.callout)
                Button("Try again") { response = nil; attempt += 1 }
            case .success(let previews) where previews.isEmpty:
                Text("No trailer or teaser is available for this movie.").font(.callout)
            case .success(let previews):
                let preview = previews[index]
                HStack {
                    Text(preview.label).font(.subheadline.bold())
                    if previews.count > 1 {
                        Text("\(index + 1) of \(previews.count)").font(.caption).foregroundStyle(.secondary)
                        Spacer()
                        Button("Next preview") { index = (index + 1) % previews.count }
                    }
                }
                TrailerPlayer(preview: preview).id(preview.id)
                Link(destination: preview.watchURL) {
                    Label("Open on \(preview.site)", systemImage: "arrow.up.right.square")
                }.font(.callout)
            }
        }
        .task(id: attempt) {
            guard response == nil else { return }
            do {
                let videos = try await TMDbDiscovery(credentials: credentials).previews(for: movieID)
                try Task.checkCancellation()
                response = .success(videos)
            } catch {
                if !Task.isCancelled { response = .failure(error) }
            }
        }
    }
}

private struct TrailerPlayer: View {
    let preview: MoviePreview
    @Environment(\.openURL) private var openURL
    @State private var page: WebPage?
    @State private var failed = false

    var body: some View {
        Color.black.aspectRatio(16.0 / 9.0, contentMode: .fit).frame(minHeight: 200)
            .overlay {
                if failed {
                    Text("Couldn’t load the player. Try opening the preview on \(preview.site).")
                        .multilineTextAlignment(.center).foregroundStyle(.white).padding()
                } else if let page {
                    WebView(page).webViewElementFullscreenBehavior(.enabled)
                        .webViewContentBackground(.hidden)
                }
            }
            .task {
                var config = WebPage.Configuration()
                config.websiteDataStore = .nonPersistent()
                config.deviceSensorAuthorization = .init(decision: .deny)
                #if os(iOS)
                config.mediaPlaybackBehavior = .allowsInlinePlayback
                #endif
                let navigation = PlayerNavigation(embed: preview.embedURL, openURL: openURL)
                let player = WebPage(configuration: config, navigationDecider: navigation)
                page = player
                do {
                    for try await event in player.load(preview.playerRequest) {
                        if event == .finished { break }
                    }
                } catch {
                    if !Task.isCancelled { failed = true }
                }
            }
            .onScrollVisibilityChange(threshold: 0.05) { visible in
                if !visible, let page, page.fullscreenState == .notInFullscreen {
                    Task { await page.pauseAllMediaPlayback() }
                }
            }
            .onDisappear {
                guard let page else { return }
                page.stopLoading()
                Task { await page.pauseAllMediaPlayback() }
            }
    }

    /// Keep the player in place when the viewer follows a provider link.
    private struct PlayerNavigation: WebPage.NavigationDeciding {
        let embed: URL
        let openURL: OpenURLAction

        func decidePolicy(for action: WebPage.NavigationAction,
                          preferences: inout WebPage.NavigationPreferences) async -> WKNavigationActionPolicy {
            guard !action.shouldPerformDownload, let url = action.request.url else { return .cancel }
            if url == embed || action.target?.isMainFrame == false { return .allow }
            if action.navigationType == .linkActivated, url.scheme == "https" { openURL(url) }
            return .cancel
        }
    }
}
