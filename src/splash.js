export function showSplash() {
  const [splash] = document.getElementById("splash").getAnimations();
  if (!splash) return;
  splash.currentTime = 0;
  splash.play();
}
