import XCTest
@testable import BijouCore

final class TMDbDiscoveryTests: XCTestCase {
    func testDirectResultsUseExistingMovieCardsAndTMDbPageLimit() throws {
        let data = Data(#"{"total_pages":650,"results":[{"id":42,"title":"Film","release_date":"1998-07-04","poster_path":"/poster.jpg"},{"id":43,"title":"Unreleased","poster_path":null}]}"#.utf8)
        let page = try TMDbDiscovery.decode(data)
        XCTAssertEqual(page.pages, 500)
        XCTAssertEqual(page.results.map(\.id), [42, 43])
        XCTAssertEqual(page.results.map(\.year), ["1998", ""])
        XCTAssertEqual(page.results.first?.poster?.absoluteString, "https://image.tmdb.org/t/p/w185/poster.jpg")
        XCTAssertNil(page.results.last?.poster)
    }

    func testPreviewsFavorOfficialTrailersAndKeepDistinctAlternatives() throws {
        let data = Data("""
        {"id":42,"results":[
          {"type":"Teaser","site":"Vimeo","key":"101","official":true},
          {"type":"Trailer","site":"YouTube","key":"abc_DEF-123","official":false},
          {"type":"Trailer","site":"Vimeo","key":"102"},
          {"type":"Trailer","site":"YouTube","key":"abc_DEF-123","official":true}
        ]}
        """.utf8)
        let previews = try MoviePreview.decode(data, for: 42)
        XCTAssertEqual(previews.map(\.label), ["Official trailer", "Trailer", "Official teaser"])
        let first = try XCTUnwrap(previews.first)
        XCTAssertEqual(first.playerRequest.url?.host, "www.youtube-nocookie.com")
        XCTAssertEqual(first.embedURL.path, "/embed/abc_DEF-123")
        XCTAssertEqual(first.watchURL.absoluteString, "https://www.youtube.com/watch?v=abc_DEF-123")
        XCTAssertNil(first.playerRequest.value(forHTTPHeaderField: "Authorization"))
        XCTAssertEqual(previews.last?.embedURL.host, "player.vimeo.com")
        XCTAssertEqual(previews.last?.watchURL.absoluteString, "https://vimeo.com/101")
        XCTAssertThrowsError(try MoviePreview.decode(data, for: 43))
    }

    func testTeaserFallbackIgnoresClipsAndInvalidPlayerKeys() throws {
        let data = Data(#"""
        {"id":73,"results":[
          {"type":"Clip","site":"Vimeo","key":"123"},
          {"type":"Trailer","site":"Other","key":"abc_DEF-123"},
          {"type":"Trailer","site":"YouTube","key":"abc_DEF-123\n"},
          {"type":"Trailer","site":"YouTube","key":"abc_DEF-123?autoplay=1"},
          {"type":"Trailer","site":"Vimeo","key":"1/../../other"},
          {"type":"Teaser","site":"Vimeo","key":"321"}
        ]}
        """#.utf8)
        XCTAssertEqual(try MoviePreview.decode(data, for: 73).map(\.label), ["Teaser"])
        XCTAssertTrue(try MoviePreview.decode(Data(#"{"id":73,"results":[]}"#.utf8), for: 73).isEmpty)
    }
}
