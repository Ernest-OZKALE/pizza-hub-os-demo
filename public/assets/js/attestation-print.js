(function () {
  const btn = document.getElementById('btn-print-attestation');
  if (btn) {
    btn.addEventListener('click', function () {
      window.print();
    });
  }
})();
