import XCTest
final class OrderTests: XCTestCase {
  @MainActor func testNativeOrder() throws {
    continueAfterFailure = false
    let app = XCUIApplication(bundleIdentifier:"uk.co.cafe1stalbans.customer")
    let safari = XCUIApplication(bundleIdentifier:"com.apple.mobilesafari")
    func find(_ target: XCUIApplication, _ text: String) -> XCUIElement {
      return target.descendants(matching:.any).matching(NSPredicate(format:"label CONTAINS[c] %@",text)).firstMatch
    }
    app.launch()
    var meal = find(app,"Breakfast roll")
    for _ in 0...3 {
      if meal.waitForExistence(timeout:10) {break}
      app.swipeUp()
      meal = find(app,"Breakfast roll")
    }
    XCTAssertTrue(meal.exists, String(app.debugDescription.prefix(6500)))
    print("Native fixture loaded")
    if !meal.isHittable {app.swipeUp()}
    meal.tap()
    print("App tapped dish")
    let spring = XCUIApplication(bundleIdentifier:"com.apple.springboard")
    for attempt in 0...12 {
      if find(safari,"Contains Wheat").waitForExistence(timeout:3){break}
      if [1,5,12].contains(attempt) {print(String(safari.debugDescription.prefix(10000)))}
      for title in ["Continue","Continue to Website","Start Using Safari","Continue to Safari","Later","Use Same Settings","Not Now","Open","Allow","Done","Use Safari","Skip"] {
        let b=safari.buttons[title].firstMatch
        if b.exists && b.isHittable {b.tap();break}
        let sys=spring.alerts.buttons[title].firstMatch
        if sys.exists && sys.isHittable {sys.tap();break}
      }
    }
    print(String(safari.debugDescription.prefix(18000)))
    XCTAssertTrue(find(safari,"Contains Wheat").waitForExistence(timeout:20))
    let egg=safari.radioButtons.firstMatch.exists ? safari.radioButtons.firstMatch : find(safari,"Egg")
    XCTAssertTrue(egg.waitForExistence(timeout:10))
    egg.tap()
    print("Tapped Egg")
    let add=find(safari,"Add to basket")
    XCTAssertTrue(add.waitForExistence(timeout:10))
    add.tap()
    print("Added breakfast roll")
    let reject=find(safari,"Reject non-essential")
    if reject.waitForExistence(timeout:5) {reject.tap()}
    let basket=find(safari,"View basket")
    XCTAssertTrue(basket.waitForExistence(timeout:10))
    basket.tap()
    print("Opened basket")
    XCTAssertTrue(find(safari,"Your basket").waitForExistence(timeout:25))
    XCTAssertTrue(find(safari,"Breakfast roll").exists)
    XCTAssertTrue(find(safari,"Egg").exists)
    print("iOS native meal, allergy, modifier and basket verified")
  }
}
