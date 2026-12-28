# Generar el APK de Turna en GitHub

Este repositorio ya incluye todo lo necesario (`capacitor.config.ts` y `.github/workflows/build-apk.yml`) para compilar la aplicación Android **sin errores** desde GitHub Actions.

## Pasos

1. **Sube este proyecto a GitHub** (rama `main` o `master`).
2. En tu repositorio de GitHub, abre la pestaña **Actions**.
3. Selecciona el flujo **Build Android APK** (se ejecuta automáticamente al subir cambios, o puedes iniciarlo manualmente con **Run workflow**).
4. Cuando termine en verde, entra a la ejecución y en **Artifacts** descarga **`Turna-APK`** (contiene `Turna.apk`).
5. Copia `Turna.apk` a tu teléfono Android, ábrelo para instalarlo y concede el permiso de **Notificaciones** en la pestaña **Notificaciones** dentro del panel de tu negocio.

## Qué incluye la versión Android

- App empaquetada con Capacitor 9 (`app.turna.citas`), ícono de Turna y modo pantalla completa.
- Notificaciones locales nativas al agendar una nueva cita y recordatorios programados antes de cada cita (15 min, 30 min, 1 hora o 2 horas antes), incluso con la app cerrada.
- Canal de notificaciones de alta prioridad con sonido y vibración.
