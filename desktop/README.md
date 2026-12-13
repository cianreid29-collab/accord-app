Construction expérimentale sur Linux dans ce dossier. Reconstruire index.html avec python build.py depuis le dossier parent. Installer dans le parent @electron/asar et @julusian/midi@3.9.0 avec npm. Prévoir zip, unzip, Node 24, Python 3, makensis et rcodesign 0.29 dans ce dossier pour la signature locale. Partir d’un répertoire de compilation neuf.

    python fetch.py
    unzip Link-source.zip -d links
    (cd links && for target in aarch64 x86_64 win; do bash compile.sh "$target"; done)
    python pad.py
    python build/prepare.py ..
    ../node_modules/.bin/asar pack app app.asar
    mkdir -p ../../output/APPLICATIONS/{macOS,Windows}
    python pack.py mac
    python pack.py win
    makensis setup.nsi

Zig 0.14.1 pour la compilation de l’horloge indépendante sous GPL v2 ou ultérieure. Ses sources et licences sont incluses dans Link-source.zip. Vérifier les conditions de diffusion de chaque composant avant toute publication. La signature locale ne certifie pas l’identité de l’éditeur.
La génération de l’icône macOS nécessite Pillow.
