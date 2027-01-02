import Link from 'next/link';
import { loadSettings, listEditions } from '@/lib/server-data';
import { MAKER, SERIES, creatorInfo } from '@/lib/site';
import Logo from '@/components/Logo';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'About the Youth Edition' };

export default async function AboutPage() {
  let settings = null;
  try {
    settings = await loadSettings();
  } catch {}
  const creator = creatorInfo(settings);
  const club = settings?.club_name || 'Leicester City';
  // Older Youth Editions that are public (the archive is only mentioned once there is something to see)
  let olderPublic = [];
  try {
    const { editions } = await listEditions();
    olderPublic = editions.filter((e) => e.is_public && !e.is_current);
  } catch {}

  return (
    <div className="prose">
      <div className="row" style={{ gap: 20, alignItems: 'center' }}>
        <Logo size={84} />
        <div>
          <div className="eyebrow">About</div>
          <h1 style={{ fontSize: 'clamp(30px, 5vw, 46px)' }}>{SERIES}</h1>
        </div>
      </div>

      <p style={{ marginTop: 20 }}>
        This site is the stats hub for <b>{creator.name}</b>’s FC27 career mode series <b>{SERIES}</b>. It keeps
        track of every season, match, player and transfer of the save, so you can look back at how the squad
        developed between episodes.
      </p>

      <div className="row" style={{ margin: '20px 0 8px' }}>
        <a className="btn yt" href={creator.channel} target="_blank" rel="noreferrer">▶ {creator.name} on YouTube</a>
        <a className="btn secondary" href={creator.subscribe} target="_blank" rel="noreferrer">Subscribe</a>
      </div>

      <h2>The challenge</h2>
      <ul>
        <li><b>One club:</b> the whole career is played with {club}.</li>
        <li><b>Academy players only:</b> the squad is built from youth academy players, who grow up together over the seasons. The only players that can be bought are <b>regens</b> (new players the game creates when a real player retires) and <b>our own former players</b>, bought back after being sold or released.</li>
        <li><b>Kit numbers by the viewers:</b> every episode a viewer gets to pick the shirt number of one player. The player page shows the number and who picked it.</li>
        <li><b>Scouting by the viewers:</b> every few in-game months the viewers choose which country to scout. Each season page lists the countries, who suggested them and which players were found there.</li>
        <li><b>Players move on:</b> when a youngster is sold, loaned out or released, you’ll find it under <Link href="/players#transfers">Transfers &amp; loans</Link> on the Players page, with the club (and the fee for a sale, or the length of a loan).</li>
      </ul>

      <h2>How the stats work</h2>
      <ul>
        <li>After each match the line-up is entered with every player’s <b>match rating</b>, <b>goals</b>, <b>assists</b> and the <b>Player of the Match</b>, as shown in the game.</li>
        <li>All player totals — appearances, goals, assists, average rating, records — are calculated from those match line-ups.</li>
        <li><b>Clean sheets</b> count for goalkeepers only: a keeper who played in a match where nothing was conceded gets one.</li>
        <li>Cup matches decided by a <b>penalty shoot-out</b> count as a win or a loss (shown as e.g. “1–1 (5–4 pens)”).</li>
        <li>League tables are copied from the game at the end of each season (or during it).</li>
        <li><b>Trophies</b> are automatic: a cup marked “Winner”, finishing top of the league or winning the promotion <b>play-offs</b> puts it in the trophy cabinet.</li>
        <li>Every player shows the season he <b>joined the first team</b>, so you can follow each academy intake.</li>
        <li>A player’s <b>overall rating</b> is noted when he signs and at the start, during and end of every season, so the player page shows how he grew.</li>
        <li>Newer matches show the <b>episode</b> they were played in and who <b>came on</b> or <b>came off</b> as a substitute (with the minute when known).</li>
        <li>Away matches are shown with the home team first, like on a real fixture list.</li>
      </ul>

      <h2>Where to start</h2>
      <ul>
        <li><Link href="/">Overview</Link> — headline numbers, form, the latest season, top scorers and the trophy cabinet.</li>
        <li><Link href="/records">Records</Link> — record book, fun facts, all-time leaderboards and charts.</li>
        <li><Link href="/seasons">Seasons</Link> — league tables, cup runs and every season’s results.</li>
        <li><Link href="/matches">Matches</Link> — every result, with line-ups and ratings.</li>
        <li><Link href="/players">Players</Link> — the academy graduates and their career numbers (filter on in squad, transferred or on loan), with transfers &amp; loans at the bottom.</li>
        <li><Link href="/search">Search</Link> — find any player (also by kit number, like “#7”) or opponent.</li>
      </ul>

      {olderPublic.length > 0 && (
        <>
          <h2>Earlier Youth Editions</h2>
          <p>
            {creator.name} has done a Youth Edition with a different club in every game since FIFA 15. The{' '}
            <Link href="/editions">archive</Link> has the stats of the earlier saves, each in its own club colours, and the{' '}
            <Link href="/editions/all-time">all-time page</Link> adds them all together.
          </p>
        </>
      )}

      <h2>Download the stats</h2>
      <p>
        Want to dig into the numbers yourself? Download <b>all stats until now</b> as an Excel file — it opens in Excel,
        Google Sheets or Numbers and is always up to date with the latest match.
      </p>
      <ul>
        <li><b>Summary</b> — the career at a glance: record, goals, top scorer and trophies.</li>
        <li><b>Players</b> — every academy player with kit number, apps, goals, assists, POTM, clean sheets and average rating.</li>
        <li><b>Matches</b> and <b>Line-ups</b> — every result, and every player’s rating, goals and assists per match.</li>
        <li><b>League tables</b>, <b>Transfers</b> and <b>Seasons</b> — including cup runs.</li>
      </ul>
      <div className="row" style={{ margin: '12px 0 8px' }}>
        <a className="btn" href="/api/export" download>⬇ Download all stats (Excel)</a>
      </div>
      <p className="muted" style={{ fontSize: 14 }}>You’ll also find this button on the Records page and at the bottom of every page.</p>

      <h2>Who made this</h2>
      <div className="maker-card">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={MAKER.avatar} alt={`${MAKER.name} logo`} width={96} height={96} />
        <p style={{ margin: 0 }}>
          This site was built by <b>{MAKER.name}</b>, a viewer of the series, to keep track of every stat of{' '}
          {creator.name}’s Youth Edition career.
        </p>
      </div>

      <h2>Small print</h2>
      <p>
        This is a fan-made website. It isn’t affiliated with EA SPORTS or {club} FC; club names and crests belong to
        their owners. Spotted a mistake in the stats? Let us know in the comments of the latest video.
      </p>
      <p>
        <b>Privacy:</b> you don’t need an account to use this site and it doesn’t ask for or store any personal data
        from visitors. Visitor numbers are counted with Vercel Web Analytics, which doesn’t use cookies. The only
        names shown are player names and the viewer names that picked a kit number or suggested a scouting trip on the channel.
      </p>
    </div>
  );
}
