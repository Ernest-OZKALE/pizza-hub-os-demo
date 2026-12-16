<?php
/**
 * Modèle de page universel WordPress — hérite automatiquement du Header, du Footer,
 * des polices et de la palette du template actif (sur les 10 templates).
 */

if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

if ( is_page( 'borne' ) ) {
    wp_safe_redirect( home_url( '/la-carte/' ), 301 );
    exit;
}

get_header();
?>

<?php
while ( have_posts() ) :
    the_post();
    ?>
    <?php if ( function_exists( 'pizza_hub_vb_has_layout' ) && function_exists( 'pizza_hub_vb_render_page_blocks' ) && pizza_hub_vb_has_layout( get_the_ID() ) ) : ?>
        <main id="main-content">
            <?php pizza_hub_vb_render_page_blocks( get_the_ID() ); ?>
        </main>
    <?php else : ?>
    <section class="ph-universal-hero">
        <div class="ph-container">
            <div class="ph-universal-breadcrumb">
                <a href="<?php echo esc_url( ph_sf_url( '/' ) ); ?>">Accueil</a> &bull; <span><?php the_title(); ?></span>
            </div>
            <h1 class="ph-universal-title"><?php the_title(); ?></h1>
        </div>
    </section>

    <main class="ph-container">
        <div class="ph-page-shell" style="max-width:1280px;">
            <div class="ph-entry-content">
                <?php the_content(); ?>
            </div>
        </div>
    </main>
    <?php endif; ?>
    <?php
endwhile;
?>

<?php get_footer(); ?>
