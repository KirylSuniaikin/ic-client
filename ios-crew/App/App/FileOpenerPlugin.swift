import Foundation
import UIKit
import Capacitor

/// iPhone twin of android-crew's FileOpenerPlugin: opens a file the web page downloaded (a salary
/// slip, a report) in the system preview, where it can also be saved or shared. A WKWebView cannot
/// save a blob. The file stays in the app's temporary folder, and only the latest one is kept.
@objc(FileOpenerPlugin)
public class FileOpenerPlugin: CAPPlugin, CAPBridgedPlugin, UIDocumentInteractionControllerDelegate {
    public let identifier = "FileOpenerPlugin"
    public let jsName = "FileOpener"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "open", returnType: CAPPluginReturnPromise)
    ]

    private static let folderName = "opened-files"
    // UIDocumentInteractionController is not retained by UIKit while it is on screen.
    private var documentController: UIDocumentInteractionController?

    @objc func open(_ call: CAPPluginCall) {
        guard let data = call.getString("data"), let filename = call.getString("filename") else {
            call.reject("data and filename are required")
            return
        }
        guard let bytes = Data(base64Encoded: data, options: .ignoreUnknownCharacters) else {
            call.reject("data is not valid base64")
            return
        }
        let url: URL
        do {
            url = try write(bytes, filename: filename)
        } catch {
            call.reject("Could not open the file", nil, error)
            return
        }
        DispatchQueue.main.async {
            guard let view = self.bridge?.viewController?.view else {
                call.reject("Could not open the file")
                return
            }
            let controller = UIDocumentInteractionController(url: url)
            controller.delegate = self
            self.documentController = controller
            if controller.presentPreview(animated: true)
                || controller.presentOptionsMenu(from: view.bounds, in: view, animated: true) {
                call.resolve()
            } else {
                call.reject("Could not open the file")
            }
        }
    }

    public func documentInteractionControllerViewControllerForPreview(
        _ controller: UIDocumentInteractionController
    ) -> UIViewController {
        return bridge?.viewController ?? UIViewController()
    }

    public func documentInteractionControllerDidEndPreview(_ controller: UIDocumentInteractionController) {
        documentController = nil
    }

    private func write(_ bytes: Data, filename: String) throws -> URL {
        let fileManager = FileManager.default
        let folder = fileManager.temporaryDirectory.appendingPathComponent(FileOpenerPlugin.folderName, isDirectory: true)
        // Slips are personal: keep only the one being opened.
        if fileManager.fileExists(atPath: folder.path) {
            try fileManager.removeItem(at: folder)
        }
        try fileManager.createDirectory(at: folder, withIntermediateDirectories: true)
        // The name comes from a response header, so it must not be able to leave the folder.
        let safeName = filename.replacingOccurrences(of: "[^\\p{L}\\p{N}._ -]", with: "_", options: .regularExpression)
        let finalName = safeName.isEmpty || safeName.hasPrefix(".") ? "_" + safeName : safeName
        let url = folder.appendingPathComponent(finalName)
        try bytes.write(to: url, options: .completeFileProtection)
        return url
    }
}
