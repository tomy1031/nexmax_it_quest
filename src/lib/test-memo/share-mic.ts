/**
 * メモの マイクを つけた まま、ゲームの「話す」も 使える ように する（管理者の デバッグモードの 間だけ）。
 * iPad の Safari は、マイクを 2回 開くと 先の 方を 止める。開いて いる マイクが あれば、写し（clone）を わたす。
 */
export function shareMic(): () => void {
  const media = navigator.mediaDevices as MediaDevices | undefined;
  if (!media?.getUserMedia) return () => undefined;
  const open = media.getUserMedia.bind(media);
  let given: MediaStreamTrack[] = [];
  media.getUserMedia = async (want) => {
    given = given.filter((x) => x.readyState === "live");
    if (want?.audio && !want.video && given[0]) {
      const copy = given[0].clone();
      given.push(copy);
      return new MediaStream([copy]);
    }
    const stream = await open(want);
    given.push(...stream.getAudioTracks());
    return stream;
  };
  return () => {
    // 自分で 足した 分を 取ると、元の 物に もどる
    delete (media as Partial<MediaDevices>).getUserMedia;
  };
}
