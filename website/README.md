# PixelCouch website — pixelcouch.angelcm.com

Landing page for PixelCouch. It's plain static HTML/CSS/JS plus one small PHP file,
so it runs on any shared or reseller hosting (cPanel, DirectAdmin, Plesk).

| File | What it does |
|---|---|
| `index.html` | The landing page (English + Spanish, auto-detected) |
| `assets/` | Styles, script, images, screenshots and animated SVGs |
| `download.php` | Redirects to the latest `.exe` on GitHub Releases (1 h cache) |
| `.htaccess` | Short links (`/github`, `/download`, `/releases`), caching, security headers, 404 |
| `404.html` | Animated "Game over" page |
| `robots.txt`, `sitemap.xml` | SEO |

Requirements: PHP 7.1+ with cURL or `allow_url_fopen`. Without PHP everything still works;
only the direct-download button would fail.

---

## 🇪🇸 Cómo subirlo a tu hosting (cPanel)

### 1. Crea el subdominio
1. Entra a **cPanel** de `angelcm.com`.
2. Busca **Dominios** (o **Subdominios** en versiones antiguas) → **Crear un nuevo dominio**.
3. Escribe `pixelcouch.angelcm.com`.
4. En **Raíz del documento** deja lo que propone, por ejemplo `/home/TUUSUARIO/pixelcouch.angelcm.com`.
5. Pulsa **Enviar**.

> En **DirectAdmin**, ve a *Subdomain Management*, crea `pixelcouch` y sube los archivos a `domains/angelcm.com/public_html/pixelcouch/`.

### 2. Sube los archivos
1. Abre **Administrador de archivos** y entra en la carpeta del subdominio.
2. Pulsa **Cargar** y sube `pixelcouch-website.zip`.
3. Haz clic derecho sobre el ZIP → **Extract**, y borra el ZIP después.
4. Activa **Configuración → Mostrar archivos ocultos** y comprueba que está `.htaccess`.

La carpeta debe quedar así: `index.html`, `download.php`, `.htaccess`, `404.html`, `robots.txt`, `sitemap.xml` y `assets/`.

### 3. Activa HTTPS (gratis)
1. cPanel → **Estado de SSL/TLS** → selecciona el subdominio → **Ejecutar AutoSSL**. Puede tardar unos minutos.
2. Cuando el candado funcione, edita `.htaccess` y quita el `#` de estas dos líneas:
   ```apache
   RewriteCond %{HTTPS} !=on
   RewriteRule ^ https://%{HTTP_HOST}%{REQUEST_URI} [L,R=301]
   ```

### 4. Comprueba que todo funciona
- `https://pixelcouch.angelcm.com/` → la página.
- `https://pixelcouch.angelcm.com/download` → empieza a descargar el instalador.
- `https://pixelcouch.angelcm.com/github` → te lleva al repositorio.
- `https://pixelcouch.angelcm.com/cualquier-cosa` → página 404 animada.

Si `/download` o `/github` dan error 404, tu hosting no tiene `mod_rewrite`. Los botones de la página
siguen funcionando, porque enlazan directo a `download.php` y a GitHub.

### 5. Comparte
Cuando compartas `https://pixelcouch.angelcm.com` en WhatsApp, X o Discord, saldrá la imagen de vista previa.
Para refrescarla en Facebook o WhatsApp usa el [Sharing Debugger de Facebook](https://developers.facebook.com/tools/debug/).
