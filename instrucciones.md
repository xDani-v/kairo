# Kairo — Developer Terminal

Actúa como un desarrollador senior especializado en Rust, aplicaciones de escritorio para Windows, emulación de terminales y arquitectura de software.

Quiero desarrollar **Kairo**, una terminal moderna, liviana y personalizable para Windows, enfocada en productividad para desarrolladores.

## 1. Visión del proyecto

Kairo debe ser una alternativa moderna a Windows Terminal y Warp, priorizando:

- Bajo consumo de RAM y CPU.
- Inicio rápido.
- Interfaz minimalista y moderna.
- Ejecución confiable de comandos.
- Personalización.
- Automatización mediante comandos personalizados.
- Integración con herramientas de desarrollo y agentes de IA.

No quiero crear una copia de Warp con todas sus funcionalidades. Quiero una terminal sencilla, eficiente y con funciones realmente útiles.

## 2. Tecnologías

Utiliza preferentemente:

- Rust para la lógica principal.
- Tauri para la aplicación de escritorio.
- TypeScript para la interfaz.
- React para los componentes visuales.
- Windows ConPTY para la comunicación con las terminales de Windows.
- SQLite o un almacenamiento local apropiado para configuraciones, historial y comandos personalizados.

Evalúa las tecnologías antes de implementarlas. Si alguna no es adecuada, explica brevemente la alternativa.

## 3. Funcionalidades principales

### Terminal

- Compatibilidad con PowerShell, CMD y WSL.
- Ejecución de aplicaciones interactivas de consola.
- Soporte para colores ANSI, Unicode y caracteres especiales.
- Manejo correcto de entrada, salida y errores.
- Pestañas y paneles divididos.
- Copiar, pegar y búsqueda dentro de la salida.
- Historial de comandos.
- Configuración del directorio inicial.
- Cierre y administración de sesiones.

### Interfaz

Diseña una interfaz moderna, minimalista y oscura.

Debe incluir:

- Barra lateral opcional.
- Pestañas de terminal.
- Paneles divididos.
- Command Palette.
- Configuración de fuente, tamaño, colores y cursor.
- Atajos de teclado personalizables.
- Indicadores de directorio, terminal y estado de ejecución.

Utiliza JetBrains Mono como fuente preferida.

Evita animaciones excesivas, efectos innecesarios y elementos que afecten al rendimiento.

## 4. Funcionalidad principal: Custom Commands

Kairo debe permitir crear comandos personalizados mediante una interfaz visual.

El usuario podrá:

- Crear, editar, duplicar y eliminar comandos.
- Asignar un nombre y una descripción.
- Elegir la terminal donde se ejecutará: PowerShell, CMD o WSL.
- Configurar el directorio de trabajo.
- Agregar múltiples comandos o pasos.
- Definir si cada paso espera a que termine el anterior.
- Ejecutar un paso en una terminal nueva.
- Ejecutar procesos en segundo plano.
- Definir parámetros reutilizables.
- Asignar atajos de teclado.
- Organizar comandos por categorías.
- Marcar comandos como favoritos.
- Importar y exportar configuraciones.

Ejemplo de comando personalizado:

Nombre: Iniciar proyecto

Terminal: PowerShell

Directorio: C:\Projects\ERP

Pasos:
1. docker compose up -d
2. php artisan serve
3. Abrir una nueva terminal con OpenCode

El usuario debe poder ejecutar toda esta secuencia mediante un único comando personalizado.

Implementa un sistema de ejecución por pasos, con control de errores y visualización del progreso.

Si un paso falla, permite detener la secuencia y mostrar el error correspondiente.

## 5. Integración con herramientas de desarrollo

Kairo debe funcionar correctamente con:

- Git.
- Docker y Docker Compose.
- PHP y Composer.
- Python.
- Node.js y npm.
- SSH.
- OpenCode.
- Claude Code.
- Codex CLI.

No desarrolles versiones propias de estas herramientas. Kairo debe permitir ejecutarlas directamente desde la terminal.

## 6. Inteligencia artificial

La integración de IA debe ser opcional.

En futuras versiones, Kairo podrá permitir:

- Generar comandos a partir de instrucciones en lenguaje natural.
- Explicar errores.
- Analizar resultados.
- Sugerir soluciones.

Nunca ejecutes automáticamente comandos peligrosos generados por IA.

Muestra el comando y solicita confirmación antes de ejecutarlo.

## 7. Rendimiento

El rendimiento es una prioridad fundamental.

Objetivos:

- Inicio rápido.
- Bajo consumo de RAM en reposo.
- Uso eficiente de CPU.
- Renderizado fluido.
- No mantener procesos innecesarios en segundo plano.
- No iniciar servicios de IA automáticamente.
- No incluir telemetría obligatoria.

Establece objetivos de rendimiento medibles y crea pruebas para verificar el consumo real.

## 8. Seguridad y confiabilidad

- No ejecutes comandos personalizados sin autorización del usuario.
- No almacenes contraseñas en texto plano.
- Valida los parámetros de los comandos.
- Maneja correctamente los errores de ejecución.
- Evita bloquear la interfaz cuando un proceso tarda mucho.
- Permite finalizar procesos de manera segura.
- No solicites permisos de administrador innecesariamente.

## 9. Arquitectura y desarrollo

Antes de comenzar a programar:

1. Analiza los requisitos.
2. Propón una arquitectura sencilla y mantenible.
3. Identifica los componentes que pueden reutilizarse.
4. Define la estructura del proyecto.
5. Explica cómo se comunicará la interfaz con el motor de terminal.
6. Identifica los riesgos técnicos de utilizar ConPTY.
7. Define un plan de desarrollo por etapas.

No implementes todas las funcionalidades de una sola vez.

Desarrolla primero una versión funcional mínima que permita abrir Kairo, iniciar PowerShell y ejecutar comandos correctamente.

Después incorpora las funcionalidades progresivamente.

## 10. Reglas de desarrollo

- Evita sobreingeniería.
- No crees abstracciones innecesarias.
- No agregues funcionalidades que no estén relacionadas con los requisitos.
- Mantén el código limpio y modular.
- Utiliza nombres claros.
- Documenta únicamente lo necesario.
- No reemplaces tecnologías sin una razón técnica.
- Prioriza soluciones simples y confiables.
- Verifica que cada funcionalidad realmente funcione.

## Objetivo final

Crear Kairo, una terminal para Windows que sea rápida, liviana, moderna y útil para desarrolladores.

Su característica diferenciadora será la capacidad de crear comandos personalizados y automatizar tareas de desarrollo mediante una interfaz visual sencilla.

Comienza analizando el proyecto y proponiendo la arquitectura y el plan de desarrollo. No generes todo el código de una sola vez. Trabajaremos por etapas, validando cada funcionalidad antes de continuar.

# 11. Compilación y distribución mediante GitHub Actions

Quiero que el proceso de compilación de Kairo se realice mediante GitHub Actions, utilizando los runners de Windows proporcionados por GitHub.

Actualmente no tengo instalado Tauri, Rust ni necesariamente todas las dependencias necesarias para compilar aplicaciones Tauri en mi computadora.

Por lo tanto, no asumas que mi entorno local está preparado para compilar Kairo.

## Objetivo

Quiero poder desarrollar el código de Kairo, subirlo a un repositorio de GitHub y permitir que GitHub compile automáticamente la aplicación para Windows.

El proceso esperado será:

1. Desarrollar y modificar el código de Kairo.
2. Subir los cambios al repositorio de GitHub.
3. GitHub Actions inicia automáticamente el proceso de compilación.
4. El runner de Windows instala o utiliza las dependencias necesarias.
5. Se compila la aplicación Tauri.
6. Se genera el instalador de Windows.
7. El instalador queda disponible para descargar desde GitHub Actions o GitHub Releases.

## Configuración de GitHub Actions

Crea un workflow de GitHub Actions que permita compilar Kairo utilizando un runner de Windows.

Utiliza preferentemente:

- `windows-latest` como entorno de compilación.
- Node.js LTS compatible con las dependencias del proyecto.
- Rust estable con el toolchain MSVC.
- Las dependencias de compilación necesarias para Tauri.
- La acción oficial de Tauri para GitHub Actions, cuando sea apropiada.

Consulta la documentación oficial de Tauri antes de implementar el workflow.

Documentación:
https://tauri.app/distribute/pipelines/github/

## Dependencias de compilación

El workflow debe encargarse de preparar el entorno de compilación.

No debe asumir que Rust, Cargo, Tauri CLI o las herramientas de compilación están instaladas previamente en el runner.

Configura correctamente las dependencias necesarias para compilar Tauri en Windows.

No intentes instalar Tauri globalmente en mi computadora como requisito para utilizar GitHub Actions.

## Generación de instaladores

Quiero que Kairo pueda generar un instalador de Windows.

Prioriza el formato:

- Instalador NSIS `.exe`

Opcionalmente, permite generar:

- Instalador MSI `.msi`

El instalador debe incluir los archivos necesarios para ejecutar Kairo y utilizar las dependencias propias de la aplicación.

No incluyas herramientas de desarrollo innecesarias en el instalador final.

## Artefactos

Después de cada compilación exitosa, quiero poder descargar el instalador generado.

Configura GitHub Actions para:

- Publicar el instalador como artifact de la ejecución.
- Mostrar claramente si la compilación fue exitosa o fallida.
- Conservar los logs de compilación.
- Permitir descargar el instalador sin necesidad de compilar localmente.

## GitHub Releases

Prepara una opción para publicar versiones oficiales de Kairo mediante GitHub Releases.

Cuando se publique una versión etiquetada, por ejemplo:

`v0.1.0`

GitHub Actions debería poder:

1. Compilar Kairo.
2. Generar el instalador.
3. Crear o actualizar la GitHub Release correspondiente.
4. Adjuntar el instalador a la release.

No publiques automáticamente versiones oficiales en cada commit.

Las compilaciones de desarrollo pueden quedar disponibles como artifacts.

## Desarrollo local

Mi computadora será principalmente el entorno para editar y desarrollar el código.

No asumas que puedo ejecutar inmediatamente:

- `cargo tauri dev`
- `npm run tauri build`
- `tauri build`

Si estos comandos requieren dependencias locales, documenta claramente cuáles son y cómo instalarlas.

Permite que pueda modificar el frontend y preparar el código sin tener que configurar inmediatamente todo el entorno de compilación de Tauri.

Si una funcionalidad requiere ejecutar la aplicación localmente, explica qué dependencias son necesarias antes de intentar ejecutarla.

## Reglas importantes

- No dependas de servicios de compilación externos de pago.
- Utiliza GitHub Actions de manera eficiente.
- Evita workflows innecesariamente complejos.
- No ejecutes compilaciones repetidas cuando no sean necesarias.
- No almacenes secretos en el repositorio.
- Utiliza los permisos mínimos necesarios en GitHub Actions.
- No publiques releases sin una etiqueta o una acción explícita.
- Mantén el proceso de compilación documentado.

## Resultado esperado

Quiero que el repositorio de Kairo esté preparado para que GitHub compile la aplicación automáticamente.

Al finalizar la configuración, proporciona:

- El archivo del workflow de GitHub Actions.
- Los archivos de configuración necesarios para Tauri.
- Las instrucciones para subir el proyecto a GitHub.
- Las instrucciones para descargar el instalador generado.
- Las instrucciones para publicar una versión oficial.

No afirmes que Kairo está compilado si el workflow todavía no se ha ejecutado correctamente.

La compilación debe verificarse mediante una ejecución real de GitHub Actions.

# 12. Identidad visual y logo de Kairo

El proyecto contará con un archivo de logo llamado:

`logo_kairo.png`

Este archivo será la imagen fuente oficial de la identidad visual de Kairo.

## Ubicación

Coloca el archivo en una carpeta de recursos del proyecto, por ejemplo:

`src-tauri/assets/logo_kairo.png`

Si el archivo todavía no existe, no inventes ni generes un logo temporal. Deja documentada su ubicación y continúa con las funcionalidades que no dependan de él.

## Uso del logo

Utiliza el logo para:

- Icono de la aplicación.
- Icono de la ventana.
- Identidad visual de la interfaz.
- Icono del instalador de Windows.
- Recursos de la aplicación generados durante la compilación.

## Iconos de Windows

Configura el proyecto para generar los recursos de icono necesarios para Tauri y Windows.

Utiliza la herramienta oficial de generación de iconos de Tauri cuando corresponda.

Genera los formatos necesarios a partir de `logo_kairo.png`, incluyendo los recursos requeridos para el instalador y la aplicación.

No cambies el diseño original del logo.

Si es necesario adaptar el tamaño, utiliza escalado de buena calidad y conserva las proporciones.

## Interfaz

Utiliza el logo en la pantalla inicial o en los elementos de identidad visual donde resulte apropiado.

Evita mostrarlo excesivamente o utilizarlo como decoración innecesaria.

La interfaz debe mantener una apariencia minimalista y profesional.

## Compilación

Asegúrate de que los recursos del logo estén incluidos correctamente en el repositorio y disponibles durante la compilación de GitHub Actions.

La aplicación compilada y el instalador deben utilizar el logo oficial de Kairo.

No dependas de rutas absolutas de mi computadora.

Utiliza rutas relativas dentro del proyecto.