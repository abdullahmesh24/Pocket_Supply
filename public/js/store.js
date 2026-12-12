const photo = document.getElementById('product-photo');
const thumbnails = document.querySelectorAll('.thumbnail');

for (const button of thumbnails) {
  button.addEventListener('click', () => {
    photo.src = button.dataset.image;
    for (const thumbnail of thumbnails) {
      thumbnail.setAttribute('aria-pressed', String(thumbnail === button));
    }
  });
}
