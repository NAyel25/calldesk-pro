// LocationProbe — application iOS de TEST pour GPS Location Changer Pro.
//
// iOS n'expose AUCUNE API publique permettant à une app de modifier la position
// du système. Cette app sert d'hôte à la simulation officielle d'Xcode :
//   Xcode ▸ Debug ▸ Simulate Location ▸ (fichier GPX exporté par la console web)
// Elle affiche la position reçue par Core Location pour vérifier que la simulation fonctionne.

import SwiftUI
import CoreLocation
import MapKit

@main
struct LocationProbeApp: App {
    var body: some Scene {
        WindowGroup { ContentView().preferredColorScheme(.dark) }
    }
}

@MainActor
final class LocationModel: NSObject, ObservableObject, CLLocationManagerDelegate {
    @Published var location: CLLocation?
    @Published var status: CLAuthorizationStatus = .notDetermined
    @Published var isSimulated: Bool?
    @Published var updates = 0
    private let manager = CLLocationManager()

    override init() {
        super.init()
        manager.delegate = self
        manager.desiredAccuracy = kCLLocationAccuracyBest
        status = manager.authorizationStatus
    }

    func start() {
        manager.requestWhenInUseAuthorization()
        manager.startUpdatingLocation()
    }

    nonisolated func locationManagerDidChangeAuthorization(_ m: CLLocationManager) {
        let s = m.authorizationStatus
        Task { @MainActor in
            self.status = s
            if s == .authorizedWhenInUse || s == .authorizedAlways { self.manager.startUpdatingLocation() }
        }
    }

    nonisolated func locationManager(_ m: CLLocationManager, didUpdateLocations locs: [CLLocation]) {
        guard let last = locs.last else { return }
        Task { @MainActor in
            self.location = last
            self.updates += 1
            if #available(iOS 15.0, *) {
                // Vrai quand la position vient de la simulation Xcode.
                self.isSimulated = last.sourceInformation?.isSimulatedBySoftware
            }
        }
    }
}

struct ContentView: View {
    @StateObject private var model = LocationModel()
    @State private var camera: MapCameraPosition = .userLocation(fallback: .automatic)

    var body: some View {
        ZStack(alignment: .bottom) {
            Map(position: $camera) { UserAnnotation() }
                .mapStyle(.standard(elevation: .realistic))
                .ignoresSafeArea()

            VStack(alignment: .leading, spacing: 10) {
                HStack {
                    Circle().fill(model.isSimulated == true ? .cyan : .green).frame(width: 10, height: 10)
                    Text(model.isSimulated == true ? "Position simulée (Xcode)" : "Position reçue")
                        .font(.headline)
                    Spacer()
                    Text("\(model.updates) maj").font(.caption).foregroundStyle(.secondary)
                }
                if let l = model.location {
                    Grid(alignment: .leading, horizontalSpacing: 24, verticalSpacing: 6) {
                        GridRow { metric("Latitude", String(format: "%.6f", l.coordinate.latitude))
                                  metric("Longitude", String(format: "%.6f", l.coordinate.longitude)) }
                        GridRow { metric("Altitude", String(format: "%.0f m", l.altitude))
                                  metric("Précision", String(format: "± %.0f m", l.horizontalAccuracy)) }
                    }
                } else {
                    Text(model.status == .denied ? "Autorisez la localisation dans Réglages." :
                            "En attente… Lancez une simulation depuis Xcode (Debug ▸ Simulate Location).")
                        .font(.subheadline).foregroundStyle(.secondary)
                }
            }
            .padding(18)
            .background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: 24))
            .padding()
        }
        .onAppear { model.start() }
    }

    private func metric(_ label: String, _ value: String) -> some View {
        VStack(alignment: .leading) {
            Text(label.uppercased()).font(.caption2).foregroundStyle(.secondary)
            Text(value).font(.system(.body, design: .monospaced))
        }
    }
}
