(function() {
    'use strict';
    window.msuFilterCat = function(cslug) {
        document.querySelectorAll('.msu-cat-btn').forEach(function(b) {
            b.classList.toggle('is-active', b.getAttribute('data-cat') === cslug);
        });
        var sec = document.getElementById('cat-' + cslug);
        if (sec) {
            var pos = sec.getBoundingClientRect().top + window.pageYOffset - 140;
            window.scrollTo({ top: pos, behavior: (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) ? 'auto' : 'smooth' });
        }
    };
})();
