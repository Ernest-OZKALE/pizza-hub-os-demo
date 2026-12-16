<?php
/**
 * Page 404 personnalisée v8.0 — 100 % Marque Blanche & Design System ph-themes-core.css
 */
if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

get_header();
?>

<main class="v8-container" style="padding:72px 24px;">
    <div class="ph-page-shell" style="text-align:center;max-width:640px;margin:0 auto;">
        <span style="display:inline-block;background:var(--ph-primary);color:var(--ph-primary-contrast);font-weight:800;font-size:13px;padding:6px 14px;border-radius:999px;margin-bottom:16px;">ERREUR 404</span>
        <h1 style="font-family:var(--ph-font-display);font-size:clamp(2rem,4vw,2.8rem);margin:0 0 14px;line-height:1.05;">Oups, cette page est introuvable !</h1>
        <p style="color:var(--ph-text-muted);font-size:16px;margin:0 0 28px;">
            La page que vous cherchez a été déplacée ou n'existe plus. Retrouvez tous nos plats, menus et bons plans sur la carte.
        </p>
        <div style="display:flex;justify-content:center;gap:12px;flex-wrap:wrap;">
            <a href="<?php echo esc_url( ph_sf_url( '/#carte-section' ) ); ?>" class="v8-btn-cta">Retour à la carte</a>
        </div>
    </div>
</main>

<?php get_footer(); ?>
