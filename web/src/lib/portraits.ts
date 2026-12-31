export function portrait(id: string, thumb = false) {
  return "./" + (thumb ? "thumbs" : "athletes") + "/" + id + ".webp";
}

export function actionPhoto(id: string, act: string) {
  return `./refs/${id}-${act}.jpg`;
}
