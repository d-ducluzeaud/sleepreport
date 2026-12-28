import ExpoModulesCore
import LinkPresentation
import UIKit
import UniformTypeIdentifiers

public final class ConsultationPdfModule: Module {
  private var sharing = false

  public func definition() -> ModuleDefinition {
    Name("ConsultationPdf")

    AsyncFunction("share") { [weak self] (payload: String, promise: Promise) in
      guard let self, !self.sharing,
            let host = self.appContext?.utilities?.currentViewController(),
            let view = host.viewIfLoaded,
            view.window?.windowScene?.activationState == .foregroundActive,
            host.presentedViewController == nil, !host.isBeingDismissed,
            !host.isBeingPresented, host.transitionCoordinator == nil,
            let data = try? ConsultationDocument.render(Data(payload.utf8)) else {
        promise.reject("ERR_PDF_UNAVAILABLE", "PDF unavailable")
        return
      }

      // Give iOS a single PDF representation. No app file, clipboard write or URL.
      let provider = NSItemProvider()
      let name = "Minuit.pdf"
      provider.suggestedName = name
      provider.registerDataRepresentation(forTypeIdentifier: UTType.pdf.identifier, visibility: .all) {
        completion in
        completion(data, nil)
        return nil
      }
      let configuration = UIActivityItemsConfiguration(itemProviders: [provider])
      // Show a neutral document icon instead of previewing report contents.
      let icon = UIGraphicsImageRenderer(size: CGSize(width: 80, height: 80)).image { _ in
        let image = UIImage(systemName: "doc.richtext")?.withTintColor(.systemIndigo, renderingMode: .alwaysOriginal)
        image?.draw(in: CGRect(x: 19, y: 14, width: 42, height: 52))
      }
      configuration.metadataProvider = { key in
        if key == .title { return name }
        guard key == .linkPresentationMetadata else { return nil }
        let metadata = LPLinkMetadata()
        metadata.title = name
        metadata.iconProvider = NSItemProvider(object: icon)
        return metadata
      }
      let sheet = UIActivityViewController(activityItemsConfiguration: configuration)
      if let popover = sheet.popoverPresentationController {
        popover.sourceView = view
        popover.sourceRect = CGRect(x: view.bounds.midX, y: view.bounds.midY, width: 1, height: 1)
      }

      self.sharing = true
      sheet.completionWithItemsHandler = { [weak self] _, _, _, error in
        self?.sharing = false
        if error != nil {
          promise.reject("ERR_PDF_SHARE", "Sharing unavailable")
        } else {
          // Dismissal is a normal outcome. Never claim successful delivery.
          promise.resolve()
        }
      }
      host.present(sheet, animated: true)
    }.runOnQueue(.main)
  }
}
