# iPhone : LocationProbe (app de test pour Xcode)

**Important :** iOS n'offre aucune API publique qui permette à une application de changer la
position GPS du système. Aucune app de l'App Store ne peut le faire légalement. GPS Location Changer
Pro ne prétend donc pas le faire.

La seule méthode officielle est la **simulation de position d'Xcode**. Elle demande un Mac, Xcode
et un iPhone branché (ou le simulateur iOS). Elle s'arrête dès que l'app de test est arrêtée depuis Xcode.

## Mise en place (une seule fois)

1. Sur le Mac : Xcode ▸ *File ▸ New ▸ Project… ▸ iOS ▸ App*, nommez-le `LocationProbe`
   (Interface : SwiftUI, cible iOS 17 minimum).
2. Remplacez le contenu de `LocationProbeApp.swift` par celui de ce dossier, et supprimez `ContentView.swift`
   (elle est incluse dans le fichier).
3. Onglet *Info* de la cible : ajoutez la clé **Privacy - Location When In Use Usage Description**
   avec le texte « Afficher la position simulée ».
4. Glissez `Paris-TourEiffel.gpx` (ou tout GPX exporté par la console web) dans le projet.
5. iPhone : *Réglages ▸ Confidentialité et sécurité ▸ Mode développeur* ▸ activer (iOS 16+).

## Simuler une position ou un trajet

1. Branchez l'iPhone et lancez `LocationProbe` (▶) depuis Xcode.
2. Menu **Debug ▸ Simulate Location** ▸ choisissez le GPX, ou *Add GPX File to Project…*.
3. Tout l'iPhone voit la position simulée **tant que la session de débogage Xcode est active**.
   L'app affiche « Position simulée (Xcode) » : c'est `isSimulatedBySoftware = true`.
4. Pour un trajet, exportez-le depuis la console web : les horodatages GPX donnent la vitesse.

Pour arrêter : *Debug ▸ Simulate Location ▸ Don't Simulate Location*, ou arrêtez l'app dans Xcode.
