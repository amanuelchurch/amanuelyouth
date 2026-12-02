// The "how it works" walkthrough video for parents and students, in English,
// kept in the public Supabase "media" bucket.

const MEDIA = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/media`;

export function HowToVideo() {
  return (
    <details className="panel howto">
      <summary>
        <span className="ico">🎬</span>
        <span className="txt"><b>Watch how it works</b><small>A 5-minute video with Elroy and Mercy</small></span>
        <span className="st">Watch</span>
      </summary>
      <video controls playsInline preload="none" poster={`${MEDIA}/how-to-english-v2.jpg`} src={`${MEDIA}/how-to-english-v2.mp4`} />
    </details>
  );
}
