<?php
/**
 * Modèle d'article de blog individuel (single.php) — SEO local & Journal du Chef.
 */

if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

get_header();
?>

<?php
while ( have_posts() ) :
    the_post();
    ?>
    <section class="ph-universal-hero">
        <div class="ph-container">
            <div class="ph-universal-breadcrumb">
                <a href="<?php echo esc_url( ph_sf_url( '/' ) ); ?>">Accueil</a> &bull;
                <a href="<?php echo esc_url( ph_sf_url( '/actualites/' ) ); ?>">Actualités</a> &bull;
                <span><?php echo esc_html( get_the_date( 'd/m/Y' ) ); ?></span>
            </div>
            <h1 class="ph-universal-title"><?php the_title(); ?></h1>
        </div>
    </section>

    <main class="ph-container">
        <article class="ph-page-shell" style="max-width:920px;">
            <?php if ( has_post_thumbnail() ) : ?>
                <div style="border-radius:var(--ph-radius);overflow:hidden;margin-bottom:28px;max-height:440px;">
                    <?php the_post_thumbnail( 'large', array( 'style' => 'width:100%;height:100%;object-fit:cover;' ) ); ?>
                </div>
            <?php endif; ?>

            <div class="ph-entry-content">
                <?php the_content(); ?>
            </div>

            <div style="margin-top:36px;padding-top:24px;border-top:1px solid var(--ph-border);display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:14px;">
                <a href="<?php echo esc_url( ph_sf_url( '/actualites/' ) ); ?>" class="ph-pill-btn">Retour aux actualités</a>
                <a href="<?php echo esc_url( ph_sf_url( '/la-carte/' ) ); ?>" class="ph-cta-btn">Commander sur la carte</a>
            </div>
        </article>
    </main>
    <?php
endwhile;
?>

<?php get_footer(); ?>
