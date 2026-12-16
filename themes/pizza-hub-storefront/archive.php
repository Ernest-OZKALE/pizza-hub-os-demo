<?php
/**
 * Modèle d'archive d'articles / catégories de blog (archive.php).
 */

if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

get_header();
?>

<section class="ph-universal-hero">
    <div class="ph-container">
        <div class="ph-universal-breadcrumb">
            <a href="<?php echo esc_url( ph_sf_url( '/' ) ); ?>">Accueil</a> &bull; <span>Journal &amp; Actualités</span>
        </div>
        <h1 class="ph-universal-title"><?php the_archive_title(); ?></h1>
    </div>
</section>

<main class="ph-container" style="padding-top:36px;padding-bottom:64px;">
    <?php if ( have_posts() ) : ?>
        <div style="display:grid;grid-template-columns:repeat(auto-fill, minmax(320px, 1fr));gap:24px;">
            <?php
            while ( have_posts() ) :
                the_post();
                ?>
                <article style="background:var(--ph-surface);border:1px solid var(--ph-border);border-radius:var(--ph-radius);box-shadow:var(--ph-shadow);padding:24px;display:flex;flex-direction:column;justify-content:space-between;gap:16px;">
                    <div>
                        <span style="font-size:11px;font-weight:800;color:var(--brand-primary);text-transform:uppercase;letter-spacing:0.06em;">
                            <?php echo esc_html( get_the_date( 'd/m/Y' ) ); ?>
                        </span>
                        <h2 style="font-family:var(--brand-font);font-size:21px;margin:8px 0 10px;line-height:1.25;">
                            <a href="<?php the_permalink(); ?>"><?php the_title(); ?></a>
                        </h2>
                        <div style="color:var(--ph-muted);font-size:14px;line-height:1.6;">
                            <?php the_excerpt(); ?>
                        </div>
                    </div>
                    <div>
                        <a href="<?php the_permalink(); ?>" class="ph-cta-btn" style="padding:9px 16px;font-size:13px;">Lire l'article</a>
                    </div>
                </article>
            <?php endwhile; ?>
        </div>
    <?php else : ?>
        <div class="ph-page-shell">
            <p>Aucun article trouvé dans cette rubrique.</p>
        </div>
    <?php endif; ?>
</main>

<?php get_footer(); ?>
