<?php
/**
 * Résultats de recherche WordPress (search.php).
 */

if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

get_header();
?>

<section class="ph-universal-hero">
    <div class="ph-container">
        <div class="ph-universal-breadcrumb">
            <a href="<?php echo esc_url( ph_sf_url( '/' ) ); ?>">Accueil</a> &bull; <span>Recherche</span>
        </div>
        <h1 class="ph-universal-title">Résultats pour &laquo; <?php echo esc_html( get_search_query() ); ?> &raquo;</h1>
    </div>
</section>

<main class="ph-container" style="padding-top:36px;padding-bottom:64px;">
    <?php if ( have_posts() ) : ?>
        <div style="display:grid;grid-template-columns:repeat(auto-fill, minmax(320px, 1fr));gap:24px;">
            <?php
            while ( have_posts() ) :
                the_post();
                ?>
                <article style="background:var(--ph-surface);border:1px solid var(--ph-border);border-radius:var(--ph-radius);box-shadow:var(--ph-shadow);padding:24px;display:flex;flex-direction:column;justify-content:space-between;gap:14px;">
                    <div>
                        <h2 style="font-family:var(--brand-font);font-size:20px;margin:0 0 8px;">
                            <a href="<?php the_permalink(); ?>"><?php the_title(); ?></a>
                        </h2>
                        <div style="color:var(--ph-muted);font-size:14px;">
                            <?php the_excerpt(); ?>
                        </div>
                    </div>
                    <a href="<?php the_permalink(); ?>" class="ph-cta-btn" style="align-self:flex-start;padding:8px 16px;font-size:13px;">Consulter</a>
                </article>
            <?php endwhile; ?>
        </div>
    <?php else : ?>
        <div class="ph-page-shell" style="text-align:center;">
            <h2 style="font-family:var(--brand-font);margin:0 0 10px;">Aucun résultat trouvé</h2>
            <p style="color:var(--ph-muted);margin:0 0 20px;">Découvrez toutes nos recettes directement sur notre carte interactive.</p>
            <a href="<?php echo esc_url( ph_sf_url( '/la-carte/' ) ); ?>" class="ph-cta-btn">Accéder à la Carte</a>
        </div>
    <?php endif; ?>
</main>

<?php get_footer(); ?>
