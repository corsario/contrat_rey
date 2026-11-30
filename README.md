# ObraPago — Control de Nómina, Asistencia y Destajo

Aplicación web offline-first y móvil Android (Capacitor) para la gestión de trabajadores de construcción, asistencia semanal, producción a destajo y nómina semanal en CUP.

## Características principales

- **Operación 100% sin conexión**: Base de datos SQLite local (`sql.js` persistido en IndexedDB en navegador; `@capacitor-community/sqlite` en Android) con migraciones versionadas en `src/db/migrations/` y precacheo PWA mediante Service Worker.
- **Control por roles sin registro público**:
  - **Contratista**: acceso completo, gestión de usuarios, borrado definitivo de registros y reapertura de nóminas cerradas.
  - **Jefe de obra**: operación completa de obras, equipo, asistencia, producción, nóminas abiertas y reportes.
- **Aritmética exacta en enteros**: Todos los importes en CUP se almacenan en centavos enteros y las cantidades/días efectivos en milésimas enteras (`1000 = 1,000`).
- **Módulo de cálculo aislado (`src/domain/nomina/`)**: Soporta modos `jornal`, `destajo` y `mixto`, cambios de asignación a mitad de semana, congelamiento de tarifas e importes al cerrar la nómina, y suite de pruebas unitarias con Vitest.
- **Reportes y exportación**: Generación local de documentos Excel (`.xlsx`) y PDF (A4 con paginación automática y espacio para firmas) en navegador y mediante `Filesystem` + `Share` en Android.
- **Respaldo completo versionado**: Exportación e importación en un solo archivo JSON con validación de esquema e integridad referencial.

## Cuentas iniciales semilla

Al iniciar por primera vez se crean dos cuentas (el sistema exige cambiar la contraseña en el primer acceso):

- **Contratista**: usuario `contratista`, contraseña inicial `Contratista2026*`
- **Jefe de obra**: usuario `jefe`, contraseña inicial `Jefe2026*`

## Requisitos previos

- Node.js 20 o superior y npm
- Para compilar APK Android: JDK 17 (o JDK 21 según versión de Gradle), Android Studio con Android SDK 34+ y variables de entorno `ANDROID_HOME` / `JAVA_HOME` configuradas.

## Instalación y desarrollo local

1. Instalar dependencias:

```bash
npm install
```

2. Ejecutar pruebas unitarias del módulo de cálculo de nómina y destajo:

```bash
npm run test
```

3. Verificar tipos TypeScript:

```bash
npm run lint
```

4. Iniciar servidor de desarrollo en navegador:

```bash
npm run dev
```

5. Compilar paquete de producción web y Service Worker PWA:

```bash
npm run build
```

## Compilación de APK Android con Capacitor

1. Compilar los artefactos web de Vite:

```bash
npm run build
```

2. Agregar la plataforma Android (solo la primera vez):

```bash
npx cap add android
```

3. Sincronizar el build web, plugins y configuración hacia el proyecto nativo Android:

```bash
npx cap sync android
```

4. Verificar permisos mínimos en `android/app/src/main/AndroidManifest.xml`:
   - La app no requiere permisos de internet en tiempo de ejecución si solo se usa localmente; conserve únicamente los permisos de almacenamiento/compartición requeridos por `@capacitor/filesystem` y `@capacitor/share`.
   - Si desea configurar iconos y pantalla de inicio personalizados en Android, reemplace los recursos `mipmap-*` y `drawable/splash.png` dentro de `android/app/src/main/res/`.

5. Abrir el proyecto en Android Studio o compilar APK de depuración por consola:

```bash
# Opción A: Abrir en Android Studio
npx cap open android

# Opción B: Compilar APK Debug desde terminal (Linux/macOS)
cd android
./gradlew assembleDebug
```

El APK de depuración se generará en:
`android/app/build/outputs/apk/debug/app-debug.apk`

## Generar APK Release firmado para producción

1. Crear el almacén de claves (`keystore`) con `keytool`:

```bash
keytool -genkey -v -keystore obrapago-release.jks -keyalg RSA -keysize 2048 -validity 10000 -alias obrapago
```

**ADVERTENCIA CRITICA DE SEGURIDAD**: Guarde el archivo `obrapago-release.jks`, su contraseña del almacén y la contraseña del alias en un lugar seguro fuera del repositorio (respaldo cifrado o bóveda). Si pierde este keystore, no podrá firmar actualizaciones futuras sobre la misma aplicación instalada en los teléfonos. Nunca suba archivos `.jks` ni contraseñas a Git.

2. Configurar la firma en `android/app/build.gradle` (o mediante `keystore.properties` ignorado por Git) y compilar el APK release:

```bash
cd android
./gradlew assembleRelease
```

El APK release firmado se generará en:
`android/app/build/outputs/apk/release/app-release.apk`

(También puede firmar manualmente con `apksigner` si compila `app-release-unsigned.apk`.)

## Lista de verificación final

- [ ] `npm run test` pasa todas las pruebas unitarias de nómina y destajo.
- [ ] `npm run lint` termina sin errores de TypeScript.
- [ ] `npm run build` genera `dist/` incluyendo `dist/sw.js` y `dist/wasm/sql-wasm.wasm`.
- [ ] Al activar el modo avión en el navegador o teléfono, la aplicación abre, inicia sesión, registra asistencia y producción, y cierra nóminas sin errores de red.
- [ ] El respaldo JSON exportado incluye todas las tablas y, al restaurarlo en otro dispositivo o tras limpiar datos, conserva intactas las nóminas cerradas con su detalle de producción congelado.
- [ ] Las exportaciones Excel y PDF se abren correctamente en el teléfono Android mediante Share/Filesystem.

## Problemas frecuentes de compilación y solución

1. **Error de versión de Java al ejecutar `./gradlew assembleDebug`**:
   - *Causa*: Gradle requiere JDK 17 o JDK 21 incompatible con JDK 8/11 antiguos.
   - *Solución*: Configure `JAVA_HOME` apuntando al JDK 17/21 incluido en Android Studio (`jbr`) y reinicie la terminal.

2. **Error `SDK location not found` en Gradle**:
   - *Causa*: No existe `android/local.properties` ni `ANDROID_HOME`.
   - *Solución*: Abra una vez la carpeta `android/` en Android Studio o cree `android/local.properties` con `sdk.dir=/ruta/a/Android/Sdk`.

3. **Cambios en React no aparecen en el APK**:
   - *Causa*: Se ejecutó Gradle sin reconstruir ni sincronizar `dist/`.
   - *Solución*: Ejecute siempre `npm run build && npx cap sync android` antes de compilar el APK.

4. **Pantalla en blanco o fallo SQLite al abrir en Android**:
   - *Causa*: Falta sincronizar el plugin `@capacitor-community/sqlite` tras instalar dependencias.
   - *Solución*: Ejecute `npx cap sync android` y limpie el proyecto en Android Studio (`Build -> Clean Project`).

5. **Error al compartir Excel/PDF en Android 11+**:
   - *Causa*: Configuración incompleta de `FileProvider` para `@capacitor/share`.
   - *Solución*: Verifique que `npx cap sync android` haya actualizado `android/app/src/main/res/xml/file_paths.xml` y que `ExportService` escriba en `Directory.Cache`.
