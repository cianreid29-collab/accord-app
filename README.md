# Accord • Piano et visualisation MIDI

[Télécharger Accord pour Mac · préversion universelle](APPLICATION/)

Une application inspirée de MIDIVisualizer permettant des fonctionnalités pédagogiques à la pratique du piano en classe et en cours d'éducation musicale.

**Version expérimentale 0.4** · [Découvrir l’atelier](ATELIER.txt) · [Crédits et licences](LICENCES.txt)

Ouvrir **index.html** dans Chrome ou Edge sur ordinateur. Le piano, les trois morceaux, les polices et les bibliothèques sont intégrés au fichier. Pas de compte, de serveur distant ni de collecte de données par l’application.

## Accueil, Mac et audio

Voir **DEMARRAGE.txt** pour les réglages. Cliquer sur le logo Accord pour revenir au choix Direct ou Apprentissage. L’introduction est silencieuse et tient compte du réglage de réduction des animations.

Sur macOS, Safari ne fournit pas [Web MIDI](https://developer.mozilla.org/fr/docs/Web/API/Navigator/requestMIDIAccess). Le lanceur Python facultatif **accord_mac.py** utilise CoreMIDI et crée une source virtuelle Accord. Les commandes et les notes passent par une session locale sur 127.0.0.1, avec un chemin aléatoire. Utiliser un seul onglet et garder l’adresse privée. Les navigateurs compatibles peuvent aussi ouvrir directement index.html. [Autorisation MIDI dans Chrome](https://developer.chrome.com/blog/web-midi-permission-prompt).

Dans Studio, l’onglet MIDI permet de tester l’envoi. L’onglet Audio enregistre une entrée stéréo avec réglage de gain, graves, aigus, réverbération et retour casque facultatif. En mode Direct, les prises audio et MIDI peuvent être déclenchées ensemble. Deux prises WAV restent disponibles pour comparaison pendant la session. Le moteur vidéo inclut le retour audio activé. Les instruments logiciels restent hébergés dans Live.

## Studio MIDI et séquence de cycle 4

Ouvrir **Cycle-4.html** pour découvrir les consignes, le routage et la fiche élève à compléter localement. **Cycle-4.pdf** est la version imprimable. **Reflets.mid** contient les quatre pistes de l’exercice. Le dossier **pistes** les propose séparément pour Live Lite, à aligner au début de la mesure 1 à 90 BPM.

Dans Accord, cliquer sur le titre, puis sur **Reflets**. La portée d’ensemble montre le thème et la basse. Le rouleau et la lecture incluent les quatre parties. Le menu Partie permet d’en isoler une. En mode Écouter, cocher **Je joue cette partie avec les autres pistes** pour remplacer la partie affichée. Les notes jouées en mode une piste par canal sont alors envoyées sur son canal.

La sortie MIDI est désactivée à l’ouverture. Choisir **Studio** puis rechercher et sélectionner le port virtuel vers Live. Laisser le bouton Clavier MIDI pour le clavier physique en entrée. Choisir un canal unique, deux canaux par registre ou un canal par piste dans l’ordre du fichier, avec réutilisation après 16 pistes. Le choix de Reflets active la répartition des quatre pistes sur les canaux 1 à 4. En Direct, sélectionner un canal unique pour choisir le timbre ou séparer le clavier au Do central. La commande de volume d’Accord pilote le piano interne. La touche Échap permet d’arrêter les notes hors dialogue. Les sons externes se règlent et s’enregistrent dans Live. La connexion n’est pas synchronisée avec l’horloge de Live.

## Jouer et projeter

- **Direct** ouvre un clavier de 88 touches, sans morceau à charger. Brancher le piano USB MIDI, cliquer sur **Clavier MIDI**, autoriser l’accès puis choisir l’entrée si nécessaire. Les notes montent en temps réel, avec vélocité et pédale de sustain CC64. Couper le son de l’application si le piano joue déjà sur ses haut-parleurs.
- Si le navigateur refuse l’accès MIDI au fichier local, ouvrir le site en HTTPS ou lancer `python -m http.server 8000 --bind 127.0.0.1` dans le dossier, puis ouvrir http://localhost:8000. Un établissement peut restreindre le MIDI. La connexion matérielle dépend du navigateur et du pilote.
- Sans instrument, jouer à la souris ou avec les touches AZERTY **Q S D F G H J K** et **Z E T Y U**. Les flèches haut/bas changent d’octave. Espace tient la pédale en Direct. Échap coupe les notes bloquées.
- **Enregistrer en MIDI** capture les nouvelles notes et la pédale. Arrêter pour télécharger le fichier. **Revoir la prise** ouvre la dernière prise de la session sur la portée. Seuls les téléchargements persistent après fermeture. La relecture simplifiée ne reproduit pas les commandes de pédale.
- La touche **I** masque ou réaffiche les commandes. Le bouton plein écran active aussi la projection. Déplacer la souris pour afficher les icônes. Les réglages du rouleau donnent accès aux couleurs, à la grille, aux particules, au clavier, à la longueur des notes, à la capture PNG et à la vidéo en temps réel. Le rendu de capture simplifie le clavier. La vidéo contient le piano interne et toute entrée audio activée. La partition est exclue de la vidéo. Cliquer sur le bouton rouge pour arrêter.

## Écouter et travailler

En mode **Apprentissage**, cliquer sur le titre pour choisir une mélodie ou importer un MIDI. La portée affiche cinq mesures. Pendant le dernier temps de la quatrième, elle glisse d’une mesure et conserve la suite à droite. En mode Pratiquer, le déplacement se fait après validation des notes. Cliquer sur la portée pour se déplacer. Espace lance ou met en pause la lecture.

Pour une première séance, choisir Frère Jacques, sélectionner la main droite et régler le tempo à 60 BPM. Activer une boucle sur les mesures 1 à 4. Écouter, puis choisir Pratiquer et jouer les notes demandées. Les accords peuvent être joués note par note. Passer à la basse ou aux deux mains. Ce mode vérifie les hauteurs, sans évaluer le rythme. L’éditeur de tutoriels est en pause. L’import des notes des anciens ateliers JSON reste possible.

## Formats et limites

- MIDI à mesure fixe de 1/4 à 16/4, premier tempo fixe entre 25 et 240 BPM, percussion du canal 10 ignorée. La transcription simplifie les durées à la double croche, les accords, les altérations, les silences et les voix superposées. Les positions des mains sont estimées par hauteur moyenne pour deux pistes distinctes, sinon la séparation se fait au Do central. En Direct, les couleurs indiquent les deux registres.
- Le lecteur utilise 30 échantillons stéréo de piano à queue avec transposition, enveloppe et dynamique. Il ne restitue pas les instruments General MIDI.
- Le bouton d’aide permet d’exporter le passage sélectionné au format MIDI par piste ou sur deux canaux par main. L’export du style dans les réglages produit un fichier **Accord.ini** pour MIDIVisualizer 7.3, avec les couleurs par canal, le fond et les options de visibilité principales. Dans [MIDIVisualizer](https://github.com/kosua20/MIDIVisualizer/releases), ouvrir le MIDI puis charger la configuration. Cet export est expérimental. Les effets et formats d’export avancés de l’application C++ restent propres à celle-ci.

## Sources et GitHub

Le fichier index.html suffit pour jouer. Pour conserver le projet sur GitHub, déposer le contenu décompressé de l’archive dans un dépôt privé ou public. Garder les mentions de licence. Ne pas publier de fichiers d’élèves ou d’arrangements sans les droits nécessaires. Pour modifier l’application, éditer les fichiers dans src puis exécuter `python3 build.py` avec Python 3 dans ce dossier. Les ressources sont incluses. Aucun téléchargement supplémentaire n’est requis.

## Remerciements

Nous remercions chaleureusement **Simon Rodriguez**, créateur de [MIDIVisualizer](https://github.com/kosua20/MIDIVisualizer). Son travail et le choix d’une licence MIT nous ont permis d’adapter les tables de disposition du clavier de [MIDIUtils.cpp](https://github.com/kosua20/MIDIVisualizer/blob/1c942137679bc1846fd278d1e57ff91c71e94b72/src/midi/MIDIUtils.cpp). Accord est une application web indépendante développée grâce au « vibe coding », en décrivant les besoins musicaux et pédagogiques et en programmant avec l’aide de l’IA. Le code C++ d’origine demeure inchangé.

Piano Yamaha C5 enregistré par **Alexander Holm**, [Salamander Grand Piano](https://github.com/Tonejs/audio/tree/master/salamander), sous [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). Les mélodies de l’Ode à la joie et de Frère Jacques sont dans le domaine public. Accompagnements simples créés pour cette démonstration. Les crédits et conditions des composants tiers sont intégrés à index.html et détaillés dans LICENCES.txt.
