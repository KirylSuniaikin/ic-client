import UIKit
import Capacitor

/// Registers IC Crew's own plugins, which live in this app rather than in an npm package.
class CrewViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(FileOpenerPlugin())
    }
}
