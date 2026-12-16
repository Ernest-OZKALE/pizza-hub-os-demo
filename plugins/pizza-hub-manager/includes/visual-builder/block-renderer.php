<?php
/**
 * Pizza Hub OS — Visual Builder : Moteur de rendu PHP Multi-Thèmes des 26 UX Blocks.
 *
 * - Hérite automatiquement de toutes les variables CSS (--ph-*) des 10 thèmes officiels.
 * - Connecté nativement à WooCommerce via `ph_sf_render_product_card()` et `wc_get_products()`.
 * - En mode preview (`$is_preview = true`), annote chaque titre, texte, bouton et image avec
 *   `data-vb-field` / `data-vb-ftype` pour l'édition directe au survol et au clic droit.
 */

if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

/**
 * Résout une URL relative (`/commander/`) ou ancre (`#infos-acces`) pour le front-end.
 */
function pizza_hub_vb_resolve_url( $url ) {
    $u = trim( (string) $url );
    if ( '' === $u ) {
        return '#';
    }
    if ( 0 === strpos( $u, '#' ) ) {
        return $u;
    }
    if ( 0 === strpos( $u, '/' ) ) {
        return function_exists( 'ph_sf_url' ) ? ph_sf_url( $u ) : home_url( $u );
    }
    return $u;
}

/**
 * Attributs d'édition directe au survol / clic droit (zéro octet sur le site public).
 */
function pizza_hub_vb_fa( $is_preview, $key, $type = 'text', $label = '', $url_key = '' ) {
    if ( ! $is_preview ) {
        return '';
    }
    $out = ' data-vb-field="' . esc_attr( $key ) . '" data-vb-ftype="' . esc_attr( $type ) . '"';
    if ( '' !== $label ) {
        $out .= ' data-vb-flabel="' . esc_attr( $label ) . '"';
    }
    if ( '' !== $url_key ) {
        $out .= ' data-vb-url-field="' . esc_attr( $url_key ) . '"';
    }
    return $out;
}

/**
 * Calcule les styles inline de surcharge locale pour un UX Block (vides par défaut -> 100 % thème actif).
 */
function pizza_hub_vb_block_inline_style( $style ) {
    $s   = is_array( $style ) ? $style : array();
    $css = '';
    $bg  = ! empty( $s['bg'] ) ? sanitize_hex_color( $s['bg'] ) : '';
    $bg2 = ! empty( $s['bg2'] ) ? sanitize_hex_color( $s['bg2'] ) : '';
    if ( $bg && $bg2 ) {
        $css .= 'background:linear-gradient(135deg,' . $bg . ' 0%,' . $bg2 . ' 100%);';
    } elseif ( $bg ) {
        $css .= '--vb-blk-bg:' . $bg . ';background-color:' . $bg . ';';
    }
    if ( ! empty( $s['text'] ) ) {
        $tx = sanitize_hex_color( $s['text'] );
        if ( $tx ) {
            $css .= '--vb-blk-text:' . $tx . ';--ph-text:' . $tx . ';color:' . $tx . ';';
        }
    }
    if ( ! empty( $s['accent'] ) ) {
        $ac = sanitize_hex_color( $s['accent'] );
        if ( $ac ) {
            $css .= '--ph-primary:' . $ac . ';--brand-primary:' . $ac . ';';
        }
    }
    if ( ! empty( $s['title_font'] ) ) {
        $tf = preg_replace( '/[^A-Za-z0-9 \-]/', '', (string) $s['title_font'] );
        if ( '' !== $tf ) {
            $css .= "--ph-font-display:'" . $tf . "',sans-serif;";
        }
    }
    if ( '' !== (string) ( $s['title_size'] ?? '' ) ) {
        $css .= '--vb-blk-title-size:' . intval( $s['title_size'] ) . 'px;';
    }
    if ( '' !== (string) ( $s['body_size'] ?? '' ) ) {
        $css .= '--vb-blk-body-size:' . intval( $s['body_size'] ) . 'px;';
    }
    if ( '' !== (string) ( $s['padding_top'] ?? '' ) ) {
        $css .= '--vb-blk-pt:' . intval( $s['padding_top'] ) . 'px;';
    }
    if ( '' !== (string) ( $s['padding_bottom'] ?? '' ) ) {
        $css .= '--vb-blk-pb:' . intval( $s['padding_bottom'] ) . 'px;';
    }
    return $css;
}

/**
 * Rend un seul UX Block (appelé aussi bien en front-end que par l'endpoint REST `/render-block`).
 */
function pizza_hub_vb_render_single_block( $blk, $is_preview = false ) {
    if ( ! is_array( $blk ) || empty( $blk['type'] ) ) {
        return '';
    }
    $visible = ! isset( $blk['visible'] ) || ! empty( $blk['visible'] );
    if ( ! $visible && ! $is_preview ) {
        return '';
    }

    $registry = pizza_hub_vb_get_block_registry();
    $type     = sanitize_key( (string) $blk['type'] );
    if ( ! isset( $registry[ $type ] ) ) {
        return '';
    }

    $c       = wp_parse_args( isset( $blk['content'] ) && is_array( $blk['content'] ) ? $blk['content'] : array(), $registry[ $type ]['defaults'] );
    $s       = isset( $blk['style'] ) && is_array( $blk['style'] ) ? $blk['style'] : array();
    $bid     = sanitize_key( (string) ( $blk['id'] ?? 'blk' ) );
    $pad_raw = (string) ( $s['padding_y'] ?? 'normal' );
    $pad     = in_array( $pad_raw, array( 'compact', 'normal', 'spacious' ), true ) ? $pad_raw : 'normal';
    $align   = ( 'center' === (string) ( $s['align'] ?? 'left' ) ) ? 'center' : 'left';
    $anchor  = ! empty( $c['anchor'] ) ? sanitize_title( (string) $c['anchor'] ) : '';
    $inline  = pizza_hub_vb_block_inline_style( $s );

    $skin     = function_exists( 'ph_sf_get_active_skin_slug' ) ? ph_sf_get_active_skin_slug() : 'american-diner';
    $branding = function_exists( 'ph_sf_get_branding' ) ? ph_sf_get_branding() : get_option( 'pizza_hub_branding', array() );
    $mod_cfg  = function_exists( 'pizza_hub_get_modular_config' ) ? pizza_hub_get_modular_config() : array();
    $site_ov  = $is_preview ? pizza_hub_vb_get_runtime_site_overrides() : array();
    if ( ! empty( $site_ov ) ) {
        if ( ! empty( $site_ov['themeId'] ) ) $skin = sanitize_key( $site_ov['themeId'] );
        if ( ! empty( $site_ov['brandName'] ) ) $branding['brand_name'] = $site_ov['brandName'];
        if ( isset( $site_ov['address'] ) ) $branding['address'] = $site_ov['address'];
        if ( isset( $site_ov['hours'] ) ) $branding['hours'] = $site_ov['hours'];
        if ( isset( $site_ov['phone'] ) ) $branding['phone'] = $site_ov['phone'];
        if ( isset( $site_ov['mapsUrl'] ) ) $branding['maps_url'] = $site_ov['mapsUrl'];
        if ( isset( $site_ov['instagram'] ) ) $branding['instagram'] = $site_ov['instagram'];
        if ( isset( $site_ov['googleReviewUrl'] ) ) $mod_cfg['design']['googleReviewUrl'] = $site_ov['googleReviewUrl'];
    }
    $brand_name = function_exists( 'ph_sf_get_brand_display_name' ) ? ph_sf_get_brand_display_name( $branding ) : ( get_bloginfo( 'name' ) ?: 'Mon Restaurant' );
    $bento_cfg  = function_exists( 'ph_sf_get_bento_preset' ) ? ph_sf_get_bento_preset( $skin ) : array();
    $base_3d    = trailingslashit( get_stylesheet_directory_uri() ) . 'assets/studio-3d/';

    $b_raw    = (string) ( $s['border_style'] ?? 'none' );
    $bstyle   = in_array( $b_raw, array( 'none', 'thin', 'shadow' ), true ) ? $b_raw : 'none';
    $hide_cls = ( ! empty( $s['hide_desktop'] ) ? ' ph-vb-hide-desktop' : '' ) . ( ! empty( $s['hide_mobile'] ) ? ' ph-vb-hide-mobile' : '' );
    $wrap_cls = 'ph-vb-block ph-vb-type-' . $type . ' ph-vb-pad-' . $pad . ' ph-vb-align-' . $align . ' ph-vb-bdr-' . $bstyle . $hide_cls . ( ! $visible ? ' ph-vb-is-hidden' : '' );
    $data_atr = ' data-vb-block-id="' . esc_attr( $bid ) . '" data-vb-block-type="' . esc_attr( $type ) . '" data-vb-block-label="' . esc_attr( $registry[ $type ]['label'] ) . '"';

    $fa = function( $k, $t = 'text', $l = '', $u = '' ) use ( $is_preview ) {
        return pizza_hub_vb_fa( $is_preview, $k, $t, $l, $u );
    };

    ob_start();
    echo '<div class="' . esc_attr( $wrap_cls ) . '"' . $data_atr . ( '' !== $anchor ? ' id="' . esc_attr( $anchor ) . '"' : '' ) . ( '' !== $inline ? ' style="' . esc_attr( $inline ) . '"' : '' ) . '>';

    switch ( $type ) {
        case 'hero_banner':
            $variant  = (string) ( $c['variant'] ?? 'auto' );
            $is_bold  = ( 'bold' === $variant ) || ( 'auto' === $variant && in_array( $skin, array( 'american-diner', 'cheesy-grill', 'flame-express', 'sweet-scoop', 'midnight-bucket' ), true ) );
            $is_photo = ( 'photo' === $variant );
            $hero_src = ! empty( $c['image_url'] ) ? $c['image_url'] : ( $bento_cfg['hero_png'] ?? ( $base_3d . 'hero-coral-smash.png' ) );
            $prim_url = pizza_hub_vb_resolve_url( $c['primary_url'] ?? '/commander/' );
            $sec_url  = pizza_hub_vb_resolve_url( $c['secondary_url'] ?? '#best-sellers' );
            $reass    = array(
                array( 'reassurance_1', $c['reassurance_1'] ?? '' ),
                array( 'reassurance_2', $c['reassurance_2'] ?? '' ),
                array( 'reassurance_3', $c['reassurance_3'] ?? '' ),
            );

            if ( $is_photo ) : ?>
                <section class="v8-hero ph-vb-hero-photo"<?php echo $fa( 'image_url', 'image', 'Photo fond Hero' ); ?> style="background-image:linear-gradient(105deg,rgba(15,23,42,0.78) 0%,rgba(15,23,42,0.45) 100%),url('<?php echo esc_url( $hero_src ); ?>');background-size:cover;background-position:center;color:#FFFFFF;">
                    <div class="v8-container" style="padding:72px 24px;max-width:840px;">
                        <h1 class="v8-hero-title" style="color:#FFFFFF;"<?php echo $fa( 'title', 'title', 'Titre principal' ); ?>><?php echo esc_html( $c['title'] ); ?></h1>
                        <p class="v8-hero-sub" style="color:rgba(255,255,255,0.9);"<?php echo $fa( 'subtitle', 'text', 'Sous-titre' ); ?>><?php echo esc_html( $c['subtitle'] ); ?></p>
                        <div class="v8-hero-ctas">
                            <?php if ( ! empty( $c['primary_label'] ) ) : ?><a href="<?php echo esc_url( $prim_url ); ?>" class="v8-btn-cta"<?php echo $fa( 'primary_label', 'button', 'Bouton principal', 'primary_url' ); ?>><?php echo esc_html( $c['primary_label'] ); ?></a><?php endif; ?>
                            <?php if ( ! empty( $c['secondary_label'] ) ) : ?><a href="<?php echo esc_url( $sec_url ); ?>" class="v8-btn-outline" style="color:#FFFFFF;border-color:rgba(255,255,255,0.5);"<?php echo $fa( 'secondary_label', 'button', 'Bouton secondaire', 'secondary_url' ); ?>><?php echo esc_html( $c['secondary_label'] ); ?></a><?php endif; ?>
                        </div>
                    </div>
                </section>
            <?php elseif ( $is_bold ) : ?>
                <section class="v8-hero" aria-label="Présentation">
                    <div class="ph-food-pattern-layer" aria-hidden="true"></div>
                    <div class="v8-container v8-hero-grid">
                        <div class="v8-hero-copy">
                            <h1 class="v8-hero-title"<?php echo $fa( 'title', 'title', 'Titre principal' ); ?>><?php echo esc_html( $c['title'] ); ?></h1>
                            <p class="v8-hero-sub"<?php echo $fa( 'subtitle', 'text', 'Sous-titre' ); ?>><?php echo esc_html( $c['subtitle'] ); ?></p>
                            <div class="v8-hero-ctas">
                                <?php if ( ! empty( $c['primary_label'] ) ) : ?><a href="<?php echo esc_url( $prim_url ); ?>" class="v8-btn-cta"<?php echo $fa( 'primary_label', 'button', 'Bouton principal', 'primary_url' ); ?>><?php echo esc_html( $c['primary_label'] ); ?></a><?php endif; ?>
                                <?php if ( ! empty( $c['secondary_label'] ) ) : ?><a href="<?php echo esc_url( $sec_url ); ?>" class="v8-btn-outline"<?php echo $fa( 'secondary_label', 'button', 'Bouton secondaire', 'secondary_url' ); ?>><?php echo esc_html( $c['secondary_label'] ); ?></a><?php endif; ?>
                            </div>
                            <div class="v8-hero-reassurance">
                                <?php foreach ( $reass as $idx => $rp ) :
                                    if ( '' === trim( $rp[1] ) ) continue; ?>
                                    <span<?php echo $fa( $rp[0], 'text', 'Point fort ' . ( $idx + 1 ) ); ?>>&#10003; <?php echo esc_html( $rp[1] ); ?></span>
                                <?php endforeach; ?>
                            </div>
                        </div>
                        <div class="v8-hero-stage">
                            <div class="v8-hero-bg-word" aria-hidden="true"><?php echo esc_html( $brand_name ); ?></div>
                            <img src="<?php echo esc_url( $hero_src ); ?>" alt="<?php echo esc_attr( $brand_name ); ?>" class="v8-hero-dish" fetchpriority="high"<?php echo $fa( 'image_url', 'image', 'Photo Hero' ); ?> />
                        </div>
                    </div>
                </section>
            <?php else : ?>
                <section class="v8-hero v8-hero--soft" aria-label="Présentation">
                    <div class="v8-container">
                        <div class="v8-soft-bento" style="grid-template-columns:1fr;">
                            <div class="v8-soft-main">
                                <div class="v8-hero-copy">
                                    <h1 class="v8-hero-title"<?php echo $fa( 'title', 'title', 'Titre principal' ); ?>><?php echo esc_html( $c['title'] ); ?></h1>
                                    <p class="v8-hero-sub"<?php echo $fa( 'subtitle', 'text', 'Sous-titre' ); ?>><?php echo esc_html( $c['subtitle'] ); ?></p>
                                    <div class="v8-hero-ctas">
                                        <?php if ( ! empty( $c['primary_label'] ) ) : ?><a href="<?php echo esc_url( $prim_url ); ?>" class="v8-btn-cta"<?php echo $fa( 'primary_label', 'button', 'Bouton principal', 'primary_url' ); ?>><?php echo esc_html( $c['primary_label'] ); ?></a><?php endif; ?>
                                        <?php if ( ! empty( $c['secondary_label'] ) ) : ?><a href="<?php echo esc_url( $sec_url ); ?>" class="v8-btn-outline"<?php echo $fa( 'secondary_label', 'button', 'Bouton secondaire', 'secondary_url' ); ?>><?php echo esc_html( $c['secondary_label'] ); ?></a><?php endif; ?>
                                    </div>
                                </div>
                                <div class="v8-hero-stage" style="min-height:260px;">
                                    <img src="<?php echo esc_url( $hero_src ); ?>" alt="<?php echo esc_attr( $brand_name ); ?>" class="v8-hero-dish" fetchpriority="high"<?php echo $fa( 'image_url', 'image', 'Photo Hero' ); ?> />
                                </div>
                            </div>
                        </div>
                    </div>
                </section>
            <?php endif;
            break;

        case 'wc_products_grid':
            $limit  = max( 1, min( 24, intval( $c['limit'] ?? 6 ) ) );
            $cols   = max( 2, min( 4, intval( $c['columns'] ?? 3 ) ) );
            $source = sanitize_key( (string) ( $c['source'] ?? 'bestsellers' ) );
            $cslug  = sanitize_title( (string) ( $c['category_slug'] ?? '' ) );
            $layout = ( 'list' === (string) ( $c['layout'] ?? 'grid' ) ) ? 'list' : 'grid';

            $args = array(
                'status'  => 'publish',
                'limit'   => 60,
                'orderby' => 'menu_order title',
                'order'   => 'ASC',
            );
            if ( 'category' === $source && '' !== $cslug ) {
                $args['category'] = array( $cslug );
            }
            $all    = function_exists( 'wc_get_products' ) ? wc_get_products( $args ) : array();
            $picked = array();
            foreach ( $all as $p ) {
                if ( 'bestsellers' === $source ) {
                    if ( 'outofstock' === $p->get_stock_status() ) continue;
                    $is_bs = '1' === (string) get_post_meta( $p->get_id(), '_ph_bestseller', true );
                    if ( $is_bs ) $picked[] = $p;
                } elseif ( 'daily_special' === $source ) {
                    if ( '1' === (string) get_post_meta( $p->get_id(), '_ph_daily_special', true ) ) $picked[] = $p;
                } elseif ( 'formulas' === $source ) {
                    if ( '1' === (string) get_post_meta( $p->get_id(), '_ph_is_formula', true ) ) $picked[] = $p;
                } elseif ( 'on_sale' === $source ) {
                    if ( $p->is_on_sale() ) $picked[] = $p;
                } else {
                    $picked[] = $p;
                }
                if ( count( $picked ) >= $limit ) break;
            }
            if ( 'bestsellers' === $source && count( $picked ) < $limit ) {
                foreach ( $all as $p ) {
                    if ( 'outofstock' === $p->get_stock_status() || in_array( $p, $picked, true ) ) continue;
                    $picked[] = $p;
                    if ( count( $picked ) >= $limit ) break;
                }
            }
            ?>
            <section class="ph-vb-sec v8-lineup-section">
                <div class="v8-container">
                    <div class="v8-section-head">
                        <div>
                            <?php if ( ! empty( $c['title'] ) ) : ?><h2 class="v8-section-title"<?php echo $fa( 'title', 'title', 'Titre de section' ); ?>><?php echo esc_html( $c['title'] ); ?></h2><?php endif; ?>
                            <?php if ( ! empty( $c['subtitle'] ) ) : ?><p class="v8-section-sub"<?php echo $fa( 'subtitle', 'text', 'Sous-titre' ); ?>><?php echo esc_html( $c['subtitle'] ); ?></p><?php endif; ?>
                        </div>
                        <?php if ( ! empty( $c['cta_label'] ) ) : ?>
                            <a href="<?php echo esc_url( pizza_hub_vb_resolve_url( $c['cta_url'] ) ); ?>" class="v8-btn-cta" style="min-height:44px;padding:10px 20px;font-size:14px;"<?php echo $fa( 'cta_label', 'button', 'Bouton d\'action', 'cta_url' ); ?>><?php echo esc_html( $c['cta_label'] ); ?></a>
                        <?php endif; ?>
                    </div>
                    <?php if ( ! empty( $picked ) ) : ?>
                        <div class="ph-vb-wc-grid ph-vb-cols-<?php echo esc_attr( (string) $cols ); ?> ph-vb-layout-<?php echo esc_attr( $layout ); ?>">
                            <?php foreach ( $picked as $p ) :
                                if ( function_exists( 'ph_sf_render_product_card' ) ) {
                                    ph_sf_render_product_card( $p );
                                }
                            endforeach; ?>
                        </div>
                    <?php else : ?>
                        <div class="ph-vb-empty-note">Aucun produit WooCommerce trouvé pour ce filtre. Ajustez la source dans l'éditeur.</div>
                    <?php endif; ?>
                </div>
            </section>
            <?php
            break;

        case 'wc_categories_bento':
            $limit = max( 2, min( 12, intval( $c['limit'] ?? 4 ) ) );
            $cols  = max( 2, min( 4, intval( $c['columns'] ?? 4 ) ) );
            $terms = get_terms( array( 'taxonomy' => 'product_cat', 'hide_empty' => true ) );
            $cats  = array();
            if ( ! is_wp_error( $terms ) && is_array( $terms ) ) {
                foreach ( $terms as $t ) {
                    if ( in_array( strtolower( $t->slug ), array( 'uncategorized', 'non-classe', 'non-classee' ), true ) ) continue;
                    $cats[] = $t;
                    if ( count( $cats ) >= $limit ) break;
                }
            }
            $order_url = pizza_hub_vb_resolve_url( '/commander/' );
            ?>
            <section class="ph-vb-sec v8-deals-section">
                <div class="v8-container">
                    <div class="v8-section-head">
                        <div>
                            <?php if ( ! empty( $c['title'] ) ) : ?><h2 class="v8-section-title"<?php echo $fa( 'title', 'title', 'Titre de section' ); ?>><?php echo esc_html( $c['title'] ); ?></h2><?php endif; ?>
                            <?php if ( ! empty( $c['subtitle'] ) ) : ?><p class="v8-section-sub"<?php echo $fa( 'subtitle', 'text', 'Sous-titre' ); ?>><?php echo esc_html( $c['subtitle'] ); ?></p><?php endif; ?>
                        </div>
                    </div>
                    <div class="ph-vb-cat-grid ph-vb-cols-<?php echo esc_attr( (string) $cols ); ?>">
                        <?php foreach ( $cats as $t ) :
                            $thumb_id = get_term_meta( $t->term_id, 'thumbnail_id', true );
                            $thumb    = $thumb_id ? wp_get_attachment_image_url( $thumb_id, 'medium_large' ) : '';
                            if ( ! $thumb && function_exists( 'wc_get_products' ) ) {
                                $first = wc_get_products( array( 'status' => 'publish', 'limit' => 1, 'category' => array( $t->slug ) ) );
                                if ( ! empty( $first[0] ) ) {
                                    $thumb = get_the_post_thumbnail_url( $first[0]->get_id(), 'medium_large' ) ?: '';
                                }
                            }
                            ?>
                            <a href="<?php echo esc_url( $order_url . '#cat-' . $t->slug ); ?>" class="v8-cat-tile-big">
                                <div class="v8-cat-tile-photo">
                                    <?php if ( $thumb ) : ?><img src="<?php echo esc_url( $thumb ); ?>" alt="<?php echo esc_attr( $t->name ); ?>" loading="lazy" /><?php endif; ?>
                                </div>
                                <div class="v8-cat-tile-band">
                                    <span class="v8-cat-tile-pill"><?php echo esc_html( $t->name ); ?></span>
                                    <span class="v8-cat-tile-count"><?php echo esc_html( $t->count . ( $t->count > 1 ? ' plats' : ' plat' ) ); ?></span>
                                </div>
                            </a>
                        <?php endforeach; ?>
                    </div>
                </div>
            </section>
            <?php
            break;

        case 'promo_banner':
            ?>
            <section class="ph-vb-sec">
                <div class="v8-container">
                    <div class="ph-vb-promo-card">
                        <div class="ph-vb-promo-copy">
                            <?php if ( ! empty( $c['title'] ) ) : ?><h2 class="ph-vb-promo-title"<?php echo $fa( 'title', 'title', 'Titre de l\'offre' ); ?>><?php echo esc_html( $c['title'] ); ?></h2><?php endif; ?>
                            <?php if ( ! empty( $c['subtitle'] ) ) : ?><p class="ph-vb-promo-sub"<?php echo $fa( 'subtitle', 'text', 'Détail de l\'offre' ); ?>><?php echo esc_html( $c['subtitle'] ); ?></p><?php endif; ?>
                            <?php if ( ! empty( $c['cta_label'] ) ) : ?>
                                <a href="<?php echo esc_url( pizza_hub_vb_resolve_url( $c['cta_url'] ) ); ?>" class="v8-btn-cta" style="margin-top:14px;"<?php echo $fa( 'cta_label', 'button', 'Bouton promo', 'cta_url' ); ?>><?php echo esc_html( $c['cta_label'] ); ?></a>
                            <?php endif; ?>
                        </div>
                        <?php if ( ! empty( $c['image_url'] ) ) : ?>
                            <div class="ph-vb-promo-media"><img src="<?php echo esc_url( $c['image_url'] ); ?>" alt="<?php echo esc_attr( $c['title'] ); ?>" loading="lazy"<?php echo $fa( 'image_url', 'image', 'Photo promo' ); ?> /></div>
                        <?php endif; ?>
                    </div>
                </div>
            </section>
            <?php
            break;

        case 'story_split':
            $img_pos = ( 'right' === (string) ( $c['image_pos'] ?? 'left' ) ) ? 'right' : 'left';
            $src     = ! empty( $c['image_url'] ) ? $c['image_url'] : ( $bento_cfg['hero_png'] ?? ( $base_3d . 'hero-coral-smash.png' ) );
            $pillars = array(
                array( 'pillar_1_t', 'pillar_1_d', $c['pillar_1_t'] ?? '', $c['pillar_1_d'] ?? '' ),
                array( 'pillar_2_t', 'pillar_2_d', $c['pillar_2_t'] ?? '', $c['pillar_2_d'] ?? '' ),
                array( 'pillar_3_t', 'pillar_3_d', $c['pillar_3_t'] ?? '', $c['pillar_3_d'] ?? '' ),
            );
            ?>
            <section class="ph-vb-sec v8-craft-section">
                <div class="v8-container">
                    <div class="v8-craft-grid <?php echo 'right' === $img_pos ? 'ph-vb-img-right' : ''; ?>">
                        <div class="v8-craft-photo">
                            <img src="<?php echo esc_url( $src ); ?>" alt="<?php echo esc_attr( $c['title'] ); ?>" loading="lazy"<?php echo $fa( 'image_url', 'image', 'Photo cuisine' ); ?> />
                        </div>
                        <div>
                            <?php if ( ! empty( $c['title'] ) ) : ?><h2 class="v8-section-title"<?php echo $fa( 'title', 'title', 'Titre savoir-faire' ); ?>><?php echo esc_html( $c['title'] ); ?></h2><?php endif; ?>
                            <?php if ( ! empty( $c['subtitle'] ) ) : ?><p class="v8-section-sub"<?php echo $fa( 'subtitle', 'text', 'Introduction' ); ?>><?php echo esc_html( $c['subtitle'] ); ?></p><?php endif; ?>
                            <div class="v8-pillars-list">
                                <?php foreach ( $pillars as $i => $pl ) :
                                    if ( '' === trim( $pl[2] ) && '' === trim( $pl[3] ) ) continue; ?>
                                    <div class="v8-pillar-item">
                                        <div>
                                            <?php if ( '' !== trim( $pl[2] ) ) : ?><strong style="display:block;font-size:16px;"<?php echo $fa( $pl[0], 'text', 'Engagement ' . ( $i + 1 ) . ' (titre)' ); ?>><?php echo esc_html( $pl[2] ); ?></strong><?php endif; ?>
                                            <?php if ( '' !== trim( $pl[3] ) ) : ?><span style="font-size:14.5px;color:var(--ph-text-muted);"<?php echo $fa( $pl[1], 'text', 'Engagement ' . ( $i + 1 ) . ' (texte)' ); ?>><?php echo esc_html( $pl[3] ); ?></span><?php endif; ?>
                                        </div>
                                    </div>
                                <?php endforeach; ?>
                            </div>
                        </div>
                    </div>
                </div>
            </section>
            <?php
            break;

        case 'reviews_google':
            $g_url   = trim( (string) ( $mod_cfg['design']['googleReviewUrl'] ?? ( $mod_cfg['modules']['googleReviewUrl'] ?? '' ) ) );
            $reviews = array(
                array( 'review_1_a', 'review_1_t', $c['review_1_a'] ?? '', $c['review_1_t'] ?? '' ),
                array( 'review_2_a', 'review_2_t', $c['review_2_a'] ?? '', $c['review_2_t'] ?? '' ),
                array( 'review_3_a', 'review_3_t', $c['review_3_a'] ?? '', $c['review_3_t'] ?? '' ),
            );
            ?>
            <section class="ph-vb-sec v8-reviews-section">
                <div class="v8-container">
                    <div class="v8-section-head">
                        <div>
                            <?php if ( ! empty( $c['title'] ) ) : ?><h2 class="v8-section-title"<?php echo $fa( 'title', 'title', 'Titre avis' ); ?>><?php echo esc_html( $c['title'] ); ?></h2><?php endif; ?>
                            <?php if ( ! empty( $c['subtitle'] ) ) : ?><p class="v8-section-sub"<?php echo $fa( 'subtitle', 'text', 'Sous-titre avis' ); ?>><?php echo esc_html( $c['subtitle'] ); ?></p><?php endif; ?>
                        </div>
                        <?php if ( '' !== $g_url && ! empty( $c['cta_label'] ) ) : ?>
                            <a href="<?php echo esc_url( $g_url ); ?>" target="_blank" rel="noopener noreferrer" class="v8-btn-cta" style="min-height:44px;padding:10px 20px;font-size:14px;"<?php echo $fa( 'cta_label', 'button', 'Bouton Google Avis' ); ?>><?php echo esc_html( $c['cta_label'] ); ?></a>
                        <?php endif; ?>
                    </div>
                    <div class="ph-vb-reviews-grid">
                        <?php foreach ( $reviews as $i => $rv ) :
                            if ( '' === trim( $rv[3] ) ) continue; ?>
                            <article class="ph-vb-review-card">
                                <p class="ph-vb-review-text"<?php echo $fa( $rv[1], 'text', 'Texte avis ' . ( $i + 1 ) ); ?>>« <?php echo esc_html( $rv[3] ); ?> »</p>
                                <strong class="ph-vb-review-author"<?php echo $fa( $rv[0], 'text', 'Auteur avis ' . ( $i + 1 ) ); ?>><?php echo esc_html( $rv[2] ?: 'Client vérifié' ); ?></strong>
                            </article>
                        <?php endforeach; ?>
                    </div>
                </div>
            </section>
            <?php
            break;

        case 'hours_map_access':
            $address  = ! empty( $branding['address'] ) ? $branding['address'] : '48 Avenue de la République, 93170 Bagnolet';
            $hours    = ! empty( $branding['hours'] ) ? $branding['hours'] : 'Lun - Dim : 11h30 - 14h30 / 18h00 - 23h00';
            $phone    = ! empty( $branding['phone'] ) ? $branding['phone'] : '01 48 55 12 34';
            $maps_url = ! empty( $branding['maps_url'] ) ? $branding['maps_url'] : ( 'https://www.google.com/maps/search/?api=1&query=' . rawurlencode( $address ) );
            ?>
            <section class="ph-vb-sec v8-info-section">
                <div class="v8-container">
                    <?php if ( ! empty( $c['title'] ) ) : ?>
                        <h2 class="v8-section-title" style="margin-bottom:20px;"<?php echo $fa( 'title', 'title', 'Titre accès & horaires' ); ?>><?php echo esc_html( $c['title'] ); ?></h2>
                    <?php endif; ?>
                    <div class="v8-info-card">
                        <div class="v8-info-col">
                            <h3>Adresse &amp; Accès</h3>
                            <p style="margin:0;font-weight:600;"><?php echo esc_html( $address ); ?></p>
                            <?php if ( ! empty( $c['maps_label'] ) ) : ?>
                                <a href="<?php echo esc_url( $maps_url ); ?>" target="_blank" rel="noopener noreferrer" class="v8-card-add-btn" style="align-self:flex-start;margin-top:6px;"<?php echo $fa( 'maps_label', 'button', 'Bouton Maps' ); ?>><?php echo esc_html( $c['maps_label'] ); ?></a>
                            <?php endif; ?>
                        </div>
                        <div class="v8-info-col">
                            <h3>Horaires d'ouverture</h3>
                            <p style="margin:0;font-weight:600;"><?php echo esc_html( $hours ); ?></p>
                        </div>
                        <div class="v8-info-col">
                            <h3>Téléphone &amp; Commande</h3>
                            <p style="margin:0;"><a href="tel:<?php echo esc_attr( preg_replace( '/\s+/', '', $phone ) ); ?>" style="font-family:var(--ph-font-display);font-size:22px;color:var(--ph-primary);"><?php echo esc_html( $phone ); ?></a></p>
                            <?php if ( ! empty( $c['cta_label'] ) ) : ?>
                                <a href="<?php echo esc_url( pizza_hub_vb_resolve_url( $c['cta_url'] ) ); ?>" class="v8-card-add-btn" style="align-self:flex-start;margin-top:6px;"<?php echo $fa( 'cta_label', 'button', 'Bouton commander', 'cta_url' ); ?>><?php echo esc_html( $c['cta_label'] ); ?></a>
                            <?php endif; ?>
                        </div>
                    </div>
                </div>
            </section>
            <?php
            break;

        case 'photo_gallery':
            $cols = max( 2, min( 4, intval( $c['columns'] ?? 4 ) ) );
            $imgs = array(
                'img_1' => $c['img_1'] ?? '',
                'img_2' => $c['img_2'] ?? '',
                'img_3' => $c['img_3'] ?? '',
                'img_4' => $c['img_4'] ?? '',
            );
            $has_imgs = count( array_filter( $imgs ) ) > 0;
            ?>
            <section class="ph-vb-sec">
                <div class="v8-container">
                    <?php if ( ! empty( $c['title'] ) ) : ?><h2 class="v8-section-title"<?php echo $fa( 'title', 'title', 'Titre galerie' ); ?>><?php echo esc_html( $c['title'] ); ?></h2><?php endif; ?>
                    <?php if ( ! empty( $c['subtitle'] ) ) : ?><p class="v8-section-sub" style="margin-bottom:24px;"<?php echo $fa( 'subtitle', 'text', 'Sous-titre galerie' ); ?>><?php echo esc_html( $c['subtitle'] ); ?></p><?php endif; ?>
                    <?php if ( $has_imgs ) : ?>
                        <div class="ph-vb-gallery ph-vb-cols-<?php echo esc_attr( (string) $cols ); ?>">
                            <?php $n = 1; foreach ( $imgs as $ik => $u ) :
                                if ( ! $u ) { $n++; continue; } ?>
                                <div class="ph-vb-gallery-item"><img src="<?php echo esc_url( $u ); ?>" alt="<?php echo esc_attr( $brand_name ); ?>" loading="lazy"<?php echo $fa( $ik, 'image', 'Photo ' . $n ); ?> /></div>
                            <?php $n++; endforeach; ?>
                        </div>
                    <?php else : ?>
                        <div class="ph-vb-empty-note"<?php echo $fa( 'img_1', 'image', 'Photo 1' ); ?>>Cliquez ou faites un clic droit ici pour choisir vos photos (Médiathèque ou 30 Photos métier).</div>
                    <?php endif; ?>
                </div>
            </section>
            <?php
            break;

        case 'faq_allergens':
            $qa = array(
                array( 'q1', 'a1', $c['q1'] ?? '', $c['a1'] ?? '' ),
                array( 'q2', 'a2', $c['q2'] ?? '', $c['a2'] ?? '' ),
                array( 'q3', 'a3', $c['q3'] ?? '', $c['a3'] ?? '' ),
            );
            ?>
            <section class="ph-vb-sec">
                <div class="v8-container" style="max-width:880px;">
                    <?php if ( ! empty( $c['title'] ) ) : ?><h2 class="v8-section-title"<?php echo $fa( 'title', 'title', 'Titre FAQ' ); ?>><?php echo esc_html( $c['title'] ); ?></h2><?php endif; ?>
                    <?php if ( ! empty( $c['subtitle'] ) ) : ?><p class="v8-section-sub" style="margin-bottom:22px;"<?php echo $fa( 'subtitle', 'text', 'Sous-titre FAQ' ); ?>><?php echo esc_html( $c['subtitle'] ); ?></p><?php endif; ?>
                    <div class="ph-vb-faq-list">
                        <?php foreach ( $qa as $i => $item ) :
                            if ( '' === trim( $item[2] ) ) continue; ?>
                            <details class="ph-vb-faq-item" open>
                                <summary<?php echo $fa( $item[0], 'text', 'Question ' . ( $i + 1 ) ); ?>><?php echo esc_html( $item[2] ); ?></summary>
                                <p<?php echo $fa( $item[1], 'text', 'Réponse ' . ( $i + 1 ) ); ?>><?php echo esc_html( $item[3] ); ?></p>
                            </details>
                        <?php endforeach; ?>
                    </div>
                    <?php if ( ! empty( $c['show_alg'] ) ) : ?>
                        <div style="margin-top:20px;">
                            <a href="<?php echo esc_url( pizza_hub_vb_resolve_url( '/faq-allergenes/' ) ); ?>" class="v8-btn-outline">Consulter la fiche des 14 allergènes (UE)</a>
                        </div>
                    <?php endif; ?>
                </div>
            </section>
            <?php
            break;

        case 'cta_ordering':
            ?>
            <section class="ph-vb-sec">
                <div class="v8-container">
                    <div class="ph-vb-cta-box">
                        <?php if ( ! empty( $c['title'] ) ) : ?><h2 class="ph-vb-cta-title"<?php echo $fa( 'title', 'title', 'Titre appel à l\'action' ); ?>><?php echo esc_html( $c['title'] ); ?></h2><?php endif; ?>
                        <?php if ( ! empty( $c['subtitle'] ) ) : ?><p class="ph-vb-cta-sub"<?php echo $fa( 'subtitle', 'text', 'Sous-titre' ); ?>><?php echo esc_html( $c['subtitle'] ); ?></p><?php endif; ?>
                        <div class="v8-hero-ctas" style="justify-content:center;margin-top:20px;">
                            <?php if ( ! empty( $c['primary_label'] ) ) : ?><a href="<?php echo esc_url( pizza_hub_vb_resolve_url( $c['primary_url'] ) ); ?>" class="v8-btn-cta"<?php echo $fa( 'primary_label', 'button', 'Bouton principal', 'primary_url' ); ?>><?php echo esc_html( $c['primary_label'] ); ?></a><?php endif; ?>
                            <?php if ( ! empty( $c['secondary_label'] ) ) : ?><a href="<?php echo esc_url( pizza_hub_vb_resolve_url( $c['secondary_url'] ) ); ?>" class="v8-btn-outline"<?php echo $fa( 'secondary_label', 'button', 'Bouton secondaire', 'secondary_url' ); ?>><?php echo esc_html( $c['secondary_label'] ); ?></a><?php endif; ?>
                        </div>
                    </div>
                </div>
            </section>
            <?php
            break;

        case 'rich_section':
            ?>
            <section class="ph-vb-sec">
                <div class="v8-container">
                    <div class="ph-vb-rich-grid <?php echo empty( $c['image_url'] ) ? 'is-text-only' : ''; ?>">
                        <div>
                            <?php if ( ! empty( $c['title'] ) ) : ?><h2 class="v8-section-title"<?php echo $fa( 'title', 'title', 'Titre' ); ?>><?php echo esc_html( $c['title'] ); ?></h2><?php endif; ?>
                            <?php if ( ! empty( $c['body'] ) ) : ?><p class="ph-vb-rich-body"<?php echo $fa( 'body', 'text', 'Texte du paragraphe' ); ?>><?php echo nl2br( esc_html( $c['body'] ) ); ?></p><?php endif; ?>
                            <?php if ( ! empty( $c['cta_label'] ) ) : ?>
                                <a href="<?php echo esc_url( pizza_hub_vb_resolve_url( $c['cta_url'] ) ); ?>" class="v8-btn-cta" style="margin-top:16px;"<?php echo $fa( 'cta_label', 'button', 'Bouton d\'action', 'cta_url' ); ?>><?php echo esc_html( $c['cta_label'] ); ?></a>
                            <?php endif; ?>
                        </div>
                        <?php if ( ! empty( $c['image_url'] ) ) : ?>
                            <div class="ph-vb-rich-img"><img src="<?php echo esc_url( $c['image_url'] ); ?>" alt="<?php echo esc_attr( $c['title'] ); ?>" loading="lazy"<?php echo $fa( 'image_url', 'image', 'Photo de section' ); ?> /></div>
                        <?php endif; ?>
                    </div>
                </div>
            </section>
            <?php
            break;

        case 'counters_highlights':
            $items = array();
            for ( $i = 1; $i <= 4; $i++ ) {
                $v = trim( (string) ( $c[ 'item' . $i . '_v' ] ?? '' ) );
                $l = trim( (string) ( $c[ 'item' . $i . '_l' ] ?? '' ) );
                if ( '' !== $v || '' !== $l ) $items[] = array( $i, $v, $l );
            }
            ?>
            <section class="ph-vb-sec">
                <div class="v8-container">
                    <?php if ( ! empty( $c['title'] ) ) : ?><h2 class="v8-section-title" style="margin-bottom:22px;"<?php echo $fa( 'title', 'title', 'Titre' ); ?>><?php echo esc_html( $c['title'] ); ?></h2><?php endif; ?>
                    <div class="ph-vb-counters-grid">
                        <?php foreach ( $items as $it ) : ?>
                            <div class="ph-vb-counter-card">
                                <strong class="ph-vb-counter-val"<?php echo $fa( 'item' . $it[0] . '_v', 'text', 'Valeur repère ' . $it[0] ); ?>><?php echo esc_html( $it[1] ); ?></strong>
                                <span class="ph-vb-counter-lbl"<?php echo $fa( 'item' . $it[0] . '_l', 'text', 'Libellé repère ' . $it[0] ); ?>><?php echo esc_html( $it[2] ); ?></span>
                            </div>
                        <?php endforeach; ?>
                    </div>
                </div>
            </section>
            <?php
            break;

        case 'video_embed':
            $vurl       = trim( (string) ( $c['video_url'] ?? '' ) );
            $embed_html = '';
            if ( preg_match( '/(?:youtube\.com\/watch\?v=|youtu\.be\/)([A-Za-z0-9_\-]{11})/', $vurl, $m ) ) {
                $embed_html = '<iframe src="https://www.youtube-nocookie.com/embed/' . esc_attr( $m[1] ) . '" title="Vidéo" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe>';
            } elseif ( preg_match( '/vimeo\.com\/(\d+)/', $vurl, $m ) ) {
                $embed_html = '<iframe src="https://player.vimeo.com/video/' . esc_attr( $m[1] ) . '" title="Vidéo" allowfullscreen></iframe>';
            } elseif ( preg_match( '/\.mp4(\?.*)?$/i', $vurl ) ) {
                $embed_html = '<video src="' . esc_url( $vurl ) . '" controls playsinline style="width:100%;height:100%;object-fit:cover;"></video>';
            }
            ?>
            <section class="ph-vb-sec">
                <div class="v8-container" style="max-width:980px;">
                    <?php if ( ! empty( $c['title'] ) ) : ?><h2 class="v8-section-title"<?php echo $fa( 'title', 'title', 'Titre vidéo' ); ?>><?php echo esc_html( $c['title'] ); ?></h2><?php endif; ?>
                    <?php if ( ! empty( $c['subtitle'] ) ) : ?><p class="v8-section-sub" style="margin-bottom:20px;"<?php echo $fa( 'subtitle', 'text', 'Sous-titre vidéo' ); ?>><?php echo esc_html( $c['subtitle'] ); ?></p><?php endif; ?>
                    <?php if ( '' !== $embed_html ) : ?>
                        <div class="ph-vb-video-frame"><?php echo $embed_html; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?></div>
                    <?php else : ?>
                        <div class="ph-vb-empty-note"<?php echo $fa( 'video_url', 'text', 'URL YouTube, Vimeo ou MP4' ); ?>>Cliquez ou faites un clic droit ici pour coller votre lien YouTube, Vimeo ou MP4.</div>
                    <?php endif; ?>
                    <?php if ( ! empty( $c['cta_label'] ) ) : ?>
                        <div style="margin-top:20px;"><a href="<?php echo esc_url( pizza_hub_vb_resolve_url( $c['cta_url'] ) ); ?>" class="v8-btn-cta"<?php echo $fa( 'cta_label', 'button', 'Bouton vidéo', 'cta_url' ); ?>><?php echo esc_html( $c['cta_label'] ); ?></a></div>
                    <?php endif; ?>
                </div>
            </section>
            <?php
            break;

        case 'map_embed':
            $addr = trim( (string) ( $c['address_ov'] ?? '' ) );
            if ( '' === $addr ) {
                $addr = ! empty( $branding['address'] ) ? $branding['address'] : 'Paris, France';
            }
            $h_px     = max( 220, min( 560, intval( $c['height'] ?? 340 ) ) );
            $maps_q   = 'https://www.google.com/maps?q=' . rawurlencode( $addr ) . '&output=embed';
            $maps_ext = 'https://www.google.com/maps/search/?api=1&query=' . rawurlencode( $addr );
            ?>
            <section class="ph-vb-sec">
                <div class="v8-container">
                    <div class="v8-section-head">
                        <div>
                            <?php if ( ! empty( $c['title'] ) ) : ?><h2 class="v8-section-title"<?php echo $fa( 'title', 'title', 'Titre carte' ); ?>><?php echo esc_html( $c['title'] ); ?></h2><?php endif; ?>
                            <?php if ( ! empty( $c['subtitle'] ) ) : ?><p class="v8-section-sub"<?php echo $fa( 'subtitle', 'text', 'Sous-titre carte' ); ?>><?php echo esc_html( $c['subtitle'] ); ?></p><?php endif; ?>
                        </div>
                        <?php if ( ! empty( $c['cta_label'] ) ) : ?>
                            <a href="<?php echo esc_url( $maps_ext ); ?>" target="_blank" rel="noopener noreferrer" class="v8-btn-cta" style="min-height:44px;padding:10px 20px;font-size:14px;"<?php echo $fa( 'cta_label', 'button', 'Bouton itinéraire' ); ?>><?php echo esc_html( $c['cta_label'] ); ?></a>
                        <?php endif; ?>
                    </div>
                    <div class="ph-vb-map-frame" style="height:<?php echo esc_attr( (string) $h_px ); ?>px;">
                        <iframe src="<?php echo esc_url( $maps_q ); ?>" loading="lazy" referrerpolicy="no-referrer-when-downgrade" title="<?php echo esc_attr( $addr ); ?>"></iframe>
                    </div>
                </div>
            </section>
            <?php
            break;

        case 'reservation_contact':
            $phone = ! empty( $branding['phone'] ) ? $branding['phone'] : '01 48 55 12 34';
            $hours = ! empty( $branding['hours'] ) ? $branding['hours'] : 'Lun - Dim : 11h30 - 14h30 / 18h00 - 23h00';
            $email = sanitize_email( (string) ( $c['email'] ?? '' ) );
            $burl  = ! empty( $c['book_url'] ) ? pizza_hub_vb_resolve_url( $c['book_url'] ) : ( 'tel:' . preg_replace( '/\s+/', '', $phone ) );
            ?>
            <section class="ph-vb-sec">
                <div class="v8-container">
                    <div class="ph-vb-cta-box">
                        <?php if ( ! empty( $c['title'] ) ) : ?><h2 class="ph-vb-cta-title"<?php echo $fa( 'title', 'title', 'Titre réservation' ); ?>><?php echo esc_html( $c['title'] ); ?></h2><?php endif; ?>
                        <?php if ( ! empty( $c['subtitle'] ) ) : ?><p class="ph-vb-cta-sub"<?php echo $fa( 'subtitle', 'text', 'Description réservation' ); ?>><?php echo esc_html( $c['subtitle'] ); ?></p><?php endif; ?>
                        <p style="margin:14px 0 0;font-size:14.5px;font-weight:700;color:var(--ph-text-muted);"><?php echo esc_html( $hours ); ?></p>
                        <div class="v8-hero-ctas" style="justify-content:center;margin-top:20px;">
                            <a href="<?php echo esc_url( $burl ); ?>" class="v8-btn-cta"<?php echo $fa( 'book_label', 'button', 'Bouton réservation', 'book_url' ); ?>><?php echo esc_html( $c['book_label'] ?: 'Appeler le restaurant' ); ?></a>
                            <?php if ( '' !== $email ) : ?>
                                <a href="mailto:<?php echo esc_attr( $email ); ?>" class="v8-btn-outline"<?php echo $fa( 'email', 'text', 'Email contact' ); ?>><?php echo esc_html( $email ); ?></a>
                            <?php endif; ?>
                        </div>
                    </div>
                </div>
            </section>
            <?php
            break;

        case 'spacer_divider':
            $h_px     = max( 12, min( 140, intval( $c['height'] ?? 40 ) ) );
            $line_raw = (string) ( $c['line'] ?? 'thin' );
            $line     = in_array( $line_raw, array( 'none', 'thin', 'full' ), true ) ? $line_raw : 'thin';
            ?>
            <div class="ph-vb-spacer" style="height:<?php echo esc_attr( (string) $h_px ); ?>px;">
                <?php if ( 'thin' === $line ) : ?><span class="ph-vb-div-thin"></span><?php elseif ( 'full' === $line ) : ?><span class="ph-vb-div-full"></span><?php endif; ?>
            </div>
            <?php
            break;

        // =====================================================================
        // 10 NOUVEAUX UX BLOCKS RESTAURATION (17 à 26)
        // =====================================================================
        case 'menu_formulas':
            $forms = array(
                array( 1, $c['f1_name'] ?? '', $c['f1_price'] ?? '', $c['f1_desc'] ?? '', $c['f1_cta'] ?? '', $c['f1_url'] ?? '/commander/', false ),
                array( 2, $c['f2_name'] ?? '', $c['f2_price'] ?? '', $c['f2_desc'] ?? '', $c['f2_cta'] ?? '', $c['f2_url'] ?? '/commander/', true ),
                array( 3, $c['f3_name'] ?? '', $c['f3_price'] ?? '', $c['f3_desc'] ?? '', $c['f3_cta'] ?? '', $c['f3_url'] ?? '/commander/', false ),
            );
            ?>
            <section class="ph-vb-sec">
                <div class="v8-container">
                    <div class="v8-section-head">
                        <div>
                            <?php if ( ! empty( $c['title'] ) ) : ?><h2 class="v8-section-title"<?php echo $fa( 'title', 'title', 'Titre formules' ); ?>><?php echo esc_html( $c['title'] ); ?></h2><?php endif; ?>
                            <?php if ( ! empty( $c['subtitle'] ) ) : ?><p class="v8-section-sub"<?php echo $fa( 'subtitle', 'text', 'Sous-titre formules' ); ?>><?php echo esc_html( $c['subtitle'] ); ?></p><?php endif; ?>
                        </div>
                    </div>
                    <div class="ph-vb-formulas-grid">
                        <?php foreach ( $forms as $f ) :
                            $n = $f[0];
                            if ( '' === trim( $f[1] ) && '' === trim( $f[3] ) ) continue; ?>
                            <article class="ph-vb-formula-card<?php echo $f[6] ? ' is-featured' : ''; ?>">
                                <div class="ph-vb-formula-head">
                                    <h3 class="ph-vb-formula-name"<?php echo $fa( 'f' . $n . '_name', 'text', 'Nom formule ' . $n ); ?>><?php echo esc_html( $f[1] ); ?></h3>
                                    <?php if ( '' !== trim( $f[2] ) ) : ?>
                                        <strong class="ph-vb-formula-price"<?php echo $fa( 'f' . $n . '_price', 'text', 'Prix formule ' . $n ); ?>><?php echo esc_html( $f[2] ); ?></strong>
                                    <?php endif; ?>
                                </div>
                                <p class="ph-vb-formula-desc"<?php echo $fa( 'f' . $n . '_desc', 'text', 'Composition formule ' . $n ); ?>><?php echo nl2br( esc_html( $f[3] ) ); ?></p>
                                <?php if ( '' !== trim( $f[4] ) ) : ?>
                                    <a href="<?php echo esc_url( pizza_hub_vb_resolve_url( $f[5] ) ); ?>" class="<?php echo $f[6] ? 'v8-btn-cta' : 'v8-btn-outline'; ?>" style="width:100%;justify-content:center;"<?php echo $fa( 'f' . $n . '_cta', 'button', 'Bouton formule ' . $n, 'f' . $n . '_url' ); ?>><?php echo esc_html( $f[4] ); ?></a>
                                <?php endif; ?>
                            </article>
                        <?php endforeach; ?>
                    </div>
                </div>
            </section>
            <?php
            break;

        case 'menu_list_editorial':
            $limit = max( 2, min( 24, intval( $c['limit'] ?? 8 ) ) );
            $cslug = sanitize_title( (string) ( $c['category_slug'] ?? '' ) );
            $args  = array( 'status' => 'publish', 'limit' => $limit, 'orderby' => 'menu_order title', 'order' => 'ASC' );
            if ( '' !== $cslug ) {
                $args['category'] = array( $cslug );
            }
            $prods = function_exists( 'wc_get_products' ) ? wc_get_products( $args ) : array();
            $order_u = pizza_hub_vb_resolve_url( $c['cta_url'] ?? '/commander/' );
            ?>
            <section class="ph-vb-sec">
                <div class="v8-container">
                    <div class="v8-section-head">
                        <div>
                            <?php if ( ! empty( $c['title'] ) ) : ?><h2 class="v8-section-title"<?php echo $fa( 'title', 'title', 'Titre carte brasserie' ); ?>><?php echo esc_html( $c['title'] ); ?></h2><?php endif; ?>
                            <?php if ( ! empty( $c['subtitle'] ) ) : ?><p class="v8-section-sub"<?php echo $fa( 'subtitle', 'text', 'Sous-titre carte' ); ?>><?php echo esc_html( $c['subtitle'] ); ?></p><?php endif; ?>
                        </div>
                        <?php if ( ! empty( $c['cta_label'] ) ) : ?>
                            <a href="<?php echo esc_url( $order_u ); ?>" class="v8-btn-cta" style="min-height:44px;padding:10px 20px;font-size:14px;"<?php echo $fa( 'cta_label', 'button', 'Bouton carte', 'cta_url' ); ?>><?php echo esc_html( $c['cta_label'] ); ?></a>
                        <?php endif; ?>
                    </div>
                    <?php if ( ! empty( $prods ) ) : ?>
                        <div class="ph-vb-menulist">
                            <?php foreach ( $prods as $p ) :
                                $desc = wp_strip_all_tags( $p->get_short_description() ?: $p->get_description() );
                                if ( strlen( $desc ) > 110 ) {
                                    $desc = mb_substr( $desc, 0, 108 ) . '...';
                                }
                                $price_num = (float) $p->get_price();
                                $price_txt = number_format( $price_num, 2, ',', ' ' ) . ' €';
                                ?>
                                <a href="<?php echo esc_url( $order_u ); ?>" class="ph-vb-menulist-row">
                                    <div class="ph-vb-menulist-top">
                                        <span class="ph-vb-menulist-name"><?php echo esc_html( $p->get_name() ); ?></span>
                                        <span class="ph-vb-menulist-rule" aria-hidden="true"></span>
                                        <strong class="ph-vb-menulist-price"><?php echo esc_html( $price_txt ); ?></strong>
                                    </div>
                                    <?php if ( '' !== $desc ) : ?>
                                        <p class="ph-vb-menulist-desc"><?php echo esc_html( $desc ); ?></p>
                                    <?php endif; ?>
                                </a>
                            <?php endforeach; ?>
                        </div>
                    <?php else : ?>
                        <div class="ph-vb-empty-note">Aucun plat WooCommerce trouvé pour cette catégorie.</div>
                    <?php endif; ?>
                </div>
            </section>
            <?php
            break;

        case 'loyalty_club':
            $perks = array(
                array( 1, $c['perk_1_t'] ?? '', $c['perk_1_d'] ?? '' ),
                array( 2, $c['perk_2_t'] ?? '', $c['perk_2_d'] ?? '' ),
                array( 3, $c['perk_3_t'] ?? '', $c['perk_3_d'] ?? '' ),
            );
            ?>
            <section class="ph-vb-sec">
                <div class="v8-container">
                    <div class="ph-vb-loyalty-box">
                        <div class="ph-vb-loyalty-head">
                            <?php if ( ! empty( $c['title'] ) ) : ?><h2 class="v8-section-title"<?php echo $fa( 'title', 'title', 'Titre fidélité' ); ?>><?php echo esc_html( $c['title'] ); ?></h2><?php endif; ?>
                            <?php if ( ! empty( $c['subtitle'] ) ) : ?><p class="v8-section-sub"<?php echo $fa( 'subtitle', 'text', 'Accroche fidélité' ); ?>><?php echo esc_html( $c['subtitle'] ); ?></p><?php endif; ?>
                        </div>
                        <div class="ph-vb-perks-grid">
                            <?php foreach ( $perks as $pk ) :
                                if ( '' === trim( $pk[1] ) && '' === trim( $pk[2] ) ) continue; ?>
                                <div class="ph-vb-perk-item">
                                    <h3<?php echo $fa( 'perk_' . $pk[0] . '_t', 'text', 'Avantage ' . $pk[0] . ' (titre)' ); ?>><?php echo esc_html( $pk[1] ); ?></h3>
                                    <p<?php echo $fa( 'perk_' . $pk[0] . '_d', 'text', 'Avantage ' . $pk[0] . ' (texte)' ); ?>><?php echo esc_html( $pk[2] ); ?></p>
                                </div>
                            <?php endforeach; ?>
                        </div>
                        <?php if ( ! empty( $c['cta_label'] ) ) : ?>
                            <div style="margin-top:24px;">
                                <a href="<?php echo esc_url( pizza_hub_vb_resolve_url( $c['cta_url'] ) ); ?>" class="v8-btn-cta"<?php echo $fa( 'cta_label', 'button', 'Bouton fidélité', 'cta_url' ); ?>><?php echo esc_html( $c['cta_label'] ); ?></a>
                            </div>
                        <?php endif; ?>
                    </div>
                </div>
            </section>
            <?php
            break;

        case 'delivery_zones':
            $modes = array(
                array( 1, $c['m1_title'] ?? '', $c['m1_desc'] ?? '' ),
                array( 2, $c['m2_title'] ?? '', $c['m2_desc'] ?? '' ),
                array( 3, $c['m3_title'] ?? '', $c['m3_desc'] ?? '' ),
            );
            ?>
            <section class="ph-vb-sec">
                <div class="v8-container">
                    <div class="v8-section-head">
                        <div>
                            <?php if ( ! empty( $c['title'] ) ) : ?><h2 class="v8-section-title"<?php echo $fa( 'title', 'title', 'Titre livraison' ); ?>><?php echo esc_html( $c['title'] ); ?></h2><?php endif; ?>
                            <?php if ( ! empty( $c['subtitle'] ) ) : ?><p class="v8-section-sub"<?php echo $fa( 'subtitle', 'text', 'Sous-titre livraison' ); ?>><?php echo esc_html( $c['subtitle'] ); ?></p><?php endif; ?>
                        </div>
                        <?php if ( ! empty( $c['cta_label'] ) ) : ?>
                            <a href="<?php echo esc_url( pizza_hub_vb_resolve_url( $c['cta_url'] ) ); ?>" class="v8-btn-cta" style="min-height:44px;padding:10px 20px;font-size:14px;"<?php echo $fa( 'cta_label', 'button', 'Bouton commande', 'cta_url' ); ?>><?php echo esc_html( $c['cta_label'] ); ?></a>
                        <?php endif; ?>
                    </div>
                    <div class="ph-vb-zones-grid">
                        <?php foreach ( $modes as $md ) :
                            if ( '' === trim( $md[1] ) ) continue; ?>
                            <div class="ph-vb-zone-card">
                                <h3<?php echo $fa( 'm' . $md[0] . '_title', 'text', 'Mode ' . $md[0] . ' (titre)' ); ?>><?php echo esc_html( $md[1] ); ?></h3>
                                <p<?php echo $fa( 'm' . $md[0] . '_desc', 'text', 'Mode ' . $md[0] . ' (texte)' ); ?>><?php echo esc_html( $md[2] ); ?></p>
                            </div>
                        <?php endforeach; ?>
                    </div>
                    <?php if ( ! empty( $c['zones_txt'] ) ) : ?>
                        <p class="ph-vb-zones-note"<?php echo $fa( 'zones_txt', 'text', 'Détail zones livrées' ); ?>><?php echo esc_html( $c['zones_txt'] ); ?></p>
                    <?php endif; ?>
                </div>
            </section>
            <?php
            break;

        case 'chef_team':
            $members = array(
                array( 1, $c['m1_name'] ?? '', $c['m1_role'] ?? '', $c['m1_bio'] ?? '', $c['m1_img'] ?? '' ),
                array( 2, $c['m2_name'] ?? '', $c['m2_role'] ?? '', $c['m2_bio'] ?? '', $c['m2_img'] ?? '' ),
                array( 3, $c['m3_name'] ?? '', $c['m3_role'] ?? '', $c['m3_bio'] ?? '', $c['m3_img'] ?? '' ),
            );
            ?>
            <section class="ph-vb-sec">
                <div class="v8-container">
                    <div class="v8-section-head">
                        <div>
                            <?php if ( ! empty( $c['title'] ) ) : ?><h2 class="v8-section-title"<?php echo $fa( 'title', 'title', 'Titre équipe' ); ?>><?php echo esc_html( $c['title'] ); ?></h2><?php endif; ?>
                            <?php if ( ! empty( $c['subtitle'] ) ) : ?><p class="v8-section-sub"<?php echo $fa( 'subtitle', 'text', 'Sous-titre équipe' ); ?>><?php echo esc_html( $c['subtitle'] ); ?></p><?php endif; ?>
                        </div>
                    </div>
                    <div class="ph-vb-team-grid">
                        <?php foreach ( $members as $mb ) :
                            if ( '' === trim( $mb[1] ) ) continue;
                            $n = $mb[0];
                            $init = strtoupper( mb_substr( trim( $mb[1] ), 0, 1 ) );
                            ?>
                            <article class="ph-vb-team-card">
                                <div class="ph-vb-team-avatar"<?php echo $fa( 'm' . $n . '_img', 'image', 'Photo ' . $mb[1] ); ?>>
                                    <?php if ( ! empty( $mb[4] ) ) : ?>
                                        <img src="<?php echo esc_url( $mb[4] ); ?>" alt="<?php echo esc_attr( $mb[1] ); ?>" loading="lazy" />
                                    <?php else : ?>
                                        <span><?php echo esc_html( $init ); ?></span>
                                    <?php endif; ?>
                                </div>
                                <h3 class="ph-vb-team-name"<?php echo $fa( 'm' . $n . '_name', 'text', 'Nom membre ' . $n ); ?>><?php echo esc_html( $mb[1] ); ?></h3>
                                <div class="ph-vb-team-role"<?php echo $fa( 'm' . $n . '_role', 'text', 'Poste membre ' . $n ); ?>><?php echo esc_html( $mb[2] ); ?></div>
                                <p class="ph-vb-team-bio"<?php echo $fa( 'm' . $n . '_bio', 'text', 'Bio membre ' . $n ); ?>><?php echo esc_html( $mb[3] ); ?></p>
                            </article>
                        <?php endforeach; ?>
                    </div>
                </div>
            </section>
            <?php
            break;

        case 'marquee_ticker':
            $sp_raw = (string) ( $c['speed'] ?? 'normal' );
            $dur    = 'slow' === $sp_raw ? '36s' : ( 'fast' === $sp_raw ? '14s' : '24s' );
            $items  = array();
            for ( $i = 1; $i <= 4; $i++ ) {
                $v = trim( (string) ( $c[ 'item_' . $i ] ?? '' ) );
                if ( '' !== $v ) $items[] = array( 'item_' . $i, $i, $v );
            }
            if ( empty( $items ) ) {
                $items[] = array( 'item_1', 1, 'CUISINÉ MINUTE À LA COMMANDE' );
            }
            ?>
            <div class="ph-vb-marquee" style="--vb-marquee-dur:<?php echo esc_attr( $dur ); ?>;">
                <div class="ph-vb-marquee-track">
                    <?php for ( $rep = 0; $rep < 3; $rep++ ) : ?>
                        <?php foreach ( $items as $it ) : ?>
                            <span class="ph-vb-marquee-item"<?php echo 0 === $rep ? $fa( $it[0], 'text', 'Message ruban ' . $it[1] ) : ''; ?>><?php echo esc_html( $it[2] ); ?></span>
                            <span class="ph-vb-marquee-sep" aria-hidden="true">/</span>
                        <?php endforeach; ?>
                    <?php endfor; ?>
                </div>
            </div>
            <?php
            break;

        case 'promo_split_cards':
            $cards = array(
                array( 1, $c['c1_title'] ?? '', $c['c1_sub'] ?? '', $c['c1_cta'] ?? '', $c['c1_url'] ?? '/commander/', $c['c1_img'] ?? '' ),
                array( 2, $c['c2_title'] ?? '', $c['c2_sub'] ?? '', $c['c2_cta'] ?? '', $c['c2_url'] ?? '/commander/', $c['c2_img'] ?? '' ),
            );
            ?>
            <section class="ph-vb-sec">
                <div class="v8-container">
                    <?php if ( ! empty( $c['title'] ) ) : ?><h2 class="v8-section-title" style="margin-bottom:22px;"<?php echo $fa( 'title', 'title', 'Titre mise en avant' ); ?>><?php echo esc_html( $c['title'] ); ?></h2><?php endif; ?>
                    <div class="ph-vb-split-cards">
                        <?php foreach ( $cards as $cd ) :
                            $n   = $cd[0];
                            $img = ! empty( $cd[5] ) ? $cd[5] : ( $bento_cfg['hero_png'] ?? ( $base_3d . 'hero-coral-smash.png' ) );
                            ?>
                            <article class="ph-vb-split-card" style="background-image:linear-gradient(180deg,rgba(15,23,42,0.18) 0%,rgba(15,23,42,0.82) 100%),url('<?php echo esc_url( $img ); ?>');"<?php echo $fa( 'c' . $n . '_img', 'image', 'Photo carte ' . $n ); ?>>
                                <div class="ph-vb-split-card-body">
                                    <h3<?php echo $fa( 'c' . $n . '_title', 'title', 'Titre carte ' . $n ); ?>><?php echo esc_html( $cd[1] ); ?></h3>
                                    <p<?php echo $fa( 'c' . $n . '_sub', 'text', 'Accroche carte ' . $n ); ?>><?php echo esc_html( $cd[2] ); ?></p>
                                    <?php if ( '' !== trim( $cd[3] ) ) : ?>
                                        <a href="<?php echo esc_url( pizza_hub_vb_resolve_url( $cd[4] ) ); ?>" class="v8-btn-cta"<?php echo $fa( 'c' . $n . '_cta', 'button', 'Bouton carte ' . $n, 'c' . $n . '_url' ); ?>><?php echo esc_html( $cd[3] ); ?></a>
                                    <?php endif; ?>
                                </div>
                            </article>
                        <?php endforeach; ?>
                    </div>
                </div>
            </section>
            <?php
            break;

        case 'catering_events':
            $opts = array(
                array( 'opt_1', $c['opt_1'] ?? '' ),
                array( 'opt_2', $c['opt_2'] ?? '' ),
                array( 'opt_3', $c['opt_3'] ?? '' ),
            );
            ?>
            <section class="ph-vb-sec">
                <div class="v8-container">
                    <div class="ph-vb-rich-grid <?php echo empty( $c['image_url'] ) ? 'is-text-only' : ''; ?>">
                        <div>
                            <?php if ( ! empty( $c['title'] ) ) : ?><h2 class="v8-section-title"<?php echo $fa( 'title', 'title', 'Titre privatisation' ); ?>><?php echo esc_html( $c['title'] ); ?></h2><?php endif; ?>
                            <?php if ( ! empty( $c['subtitle'] ) ) : ?><p class="ph-vb-rich-body"<?php echo $fa( 'subtitle', 'text', 'Description privatisation' ); ?>><?php echo esc_html( $c['subtitle'] ); ?></p><?php endif; ?>
                            <ul class="ph-vb-catering-list">
                                <?php foreach ( $opts as $i => $op ) :
                                    if ( '' === trim( $op[1] ) ) continue; ?>
                                    <li<?php echo $fa( $op[0], 'text', 'Prestation ' . ( $i + 1 ) ); ?>><?php echo esc_html( $op[1] ); ?></li>
                                <?php endforeach; ?>
                            </ul>
                            <?php if ( ! empty( $c['cta_label'] ) ) : ?>
                                <a href="<?php echo esc_url( pizza_hub_vb_resolve_url( $c['cta_url'] ) ); ?>" class="v8-btn-cta" style="margin-top:18px;"<?php echo $fa( 'cta_label', 'button', 'Bouton devis', 'cta_url' ); ?>><?php echo esc_html( $c['cta_label'] ); ?></a>
                            <?php endif; ?>
                        </div>
                        <?php if ( ! empty( $c['image_url'] ) ) : ?>
                            <div class="ph-vb-rich-img"><img src="<?php echo esc_url( $c['image_url'] ); ?>" alt="<?php echo esc_attr( $c['title'] ); ?>" loading="lazy"<?php echo $fa( 'image_url', 'image', 'Photo événement' ); ?> /></div>
                        <?php endif; ?>
                    </div>
                </div>
            </section>
            <?php
            break;

        case 'social_feed_showcase':
            $ig_url = ! empty( $c['cta_url'] ) ? $c['cta_url'] : ( ! empty( $branding['instagram'] ) ? $branding['instagram'] : '#' );
            $imgs   = array(
                'img_1' => $c['img_1'] ?? '',
                'img_2' => $c['img_2'] ?? '',
                'img_3' => $c['img_3'] ?? '',
                'img_4' => $c['img_4'] ?? '',
            );
            $has_imgs = count( array_filter( $imgs ) ) > 0;
            ?>
            <section class="ph-vb-sec">
                <div class="v8-container">
                    <div class="v8-section-head">
                        <div>
                            <?php if ( ! empty( $c['title'] ) ) : ?><h2 class="v8-section-title"<?php echo $fa( 'title', 'title', 'Titre réseaux' ); ?>><?php echo esc_html( $c['title'] ); ?></h2><?php endif; ?>
                            <?php if ( ! empty( $c['handle'] ) ) : ?><p class="v8-section-sub"<?php echo $fa( 'handle', 'text', 'Identifiant réseau' ); ?>><?php echo esc_html( $c['handle'] ); ?></p><?php endif; ?>
                        </div>
                        <?php if ( ! empty( $c['cta_label'] ) ) : ?>
                            <a href="<?php echo esc_url( pizza_hub_vb_resolve_url( $ig_url ) ); ?>" target="_blank" rel="noopener noreferrer" class="v8-btn-outline"<?php echo $fa( 'cta_label', 'button', 'Bouton Instagram', 'cta_url' ); ?>><?php echo esc_html( $c['cta_label'] ); ?></a>
                        <?php endif; ?>
                    </div>
                    <?php if ( $has_imgs ) : ?>
                        <div class="ph-vb-social-grid">
                            <?php $n = 1; foreach ( $imgs as $ik => $u ) :
                                if ( ! $u ) { $n++; continue; } ?>
                                <div class="ph-vb-social-tile"><img src="<?php echo esc_url( $u ); ?>" alt="<?php echo esc_attr( $brand_name ); ?>" loading="lazy"<?php echo $fa( $ik, 'image', 'Photo Instagram ' . $n ); ?> /></div>
                            <?php $n++; endforeach; ?>
                        </div>
                    <?php else : ?>
                        <div class="ph-vb-empty-note"<?php echo $fa( 'img_1', 'image', 'Photo Instagram 1' ); ?>>Cliquez ou faites un clic droit ici pour sélectionner vos 4 photos (Médiathèque ou 30 Photos métier).</div>
                    <?php endif; ?>
                </div>
            </section>
            <?php
            break;

        case 'steps_how_it_works':
            $steps = array(
                array( 1, $c['s1_title'] ?? '', $c['s1_desc'] ?? '' ),
                array( 2, $c['s2_title'] ?? '', $c['s2_desc'] ?? '' ),
                array( 3, $c['s3_title'] ?? '', $c['s3_desc'] ?? '' ),
            );
            ?>
            <section class="ph-vb-sec">
                <div class="v8-container">
                    <div class="v8-section-head">
                        <div>
                            <?php if ( ! empty( $c['title'] ) ) : ?><h2 class="v8-section-title"<?php echo $fa( 'title', 'title', 'Titre parcours' ); ?>><?php echo esc_html( $c['title'] ); ?></h2><?php endif; ?>
                            <?php if ( ! empty( $c['subtitle'] ) ) : ?><p class="v8-section-sub"<?php echo $fa( 'subtitle', 'text', 'Sous-titre parcours' ); ?>><?php echo esc_html( $c['subtitle'] ); ?></p><?php endif; ?>
                        </div>
                        <?php if ( ! empty( $c['cta_label'] ) ) : ?>
                            <a href="<?php echo esc_url( pizza_hub_vb_resolve_url( $c['cta_url'] ) ); ?>" class="v8-btn-cta" style="min-height:44px;padding:10px 20px;font-size:14px;"<?php echo $fa( 'cta_label', 'button', 'Bouton commander', 'cta_url' ); ?>><?php echo esc_html( $c['cta_label'] ); ?></a>
                        <?php endif; ?>
                    </div>
                    <div class="ph-vb-steps-grid">
                        <?php foreach ( $steps as $st ) :
                            if ( '' === trim( $st[1] ) ) continue; ?>
                            <div class="ph-vb-step-card">
                                <h3<?php echo $fa( 's' . $st[0] . '_title', 'text', 'Étape ' . $st[0] . ' (titre)' ); ?>><?php echo esc_html( $st[1] ); ?></h3>
                                <p<?php echo $fa( 's' . $st[0] . '_desc', 'text', 'Étape ' . $st[0] . ' (texte)' ); ?>><?php echo esc_html( $st[2] ); ?></p>
                            </div>
                        <?php endforeach; ?>
                    </div>
                </div>
            </section>
            <?php
            break;
    }

    echo '</div>';
    return (string) ob_get_clean();
}

/**
 * Rend l'ensemble des UX Blocks d'une page (`front` ou ID WP).
 */
function pizza_hub_vb_render_page_blocks( $page_key = 'front' ) {
    $is_prev = pizza_hub_vb_is_preview_request();
    $key     = pizza_hub_vb_normalize_page_key( $page_key );
    $res     = pizza_hub_vb_get_page_layout( $key, $is_prev, $is_prev && 'front' === $key );
    if ( empty( $res['blocks'] ) ) {
        return false;
    }
    echo '<div id="ph-vb-canvas-root" data-vb-page-key="' . esc_attr( $key ) . '">';
    foreach ( $res['blocks'] as $blk ) {
        echo pizza_hub_vb_render_single_block( $blk, $is_prev ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
    }
    echo '</div>';
    return true;
}
