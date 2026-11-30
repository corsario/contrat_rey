# Asegúrate de no subir claves privadas ni archivos temporales de Android
printf "\n*.jks\n*.keystore\nkeystore.properties\nandroid/local.properties\nandroid/.gradle/\nandroid/app/build/\n" >> .gitignore

git init
git add .
git commit -m "Versión inicial ObraPago"
git branch -M main
git remote add origin https://github.com/corsario/contrat_rey.git
git push -u origin main