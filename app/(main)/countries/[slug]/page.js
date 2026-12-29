import { notFound } from 'next/navigation';
import { loadVisibleEditions } from '@/lib/server-data';
import { slugOf } from '@/lib/links';
import { prepare, countryDetail } from '@/lib/entities';
import CountryView from '@/views/CountryView';

export const dynamic = 'force-dynamic';

const safeDecode = (s) => {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
};

async function load(params) {
  const { slug } = await params;
  const { editions, demo } = await loadVisibleEditions();
  const eds = prepare(editions);
  return { eds, demo, item: countryDetail(eds, slugOf(safeDecode(slug))) };
}

export async function generateMetadata({ params }) {
  try {
    const { item } = await load(params);
    if (!item) return { title: 'Not found' };
    const title = item.name;
    return { title, openGraph: { title }, twitter: { title } };
  } catch {
    return {};
  }
}

export default async function Page({ params }) {
  const { eds, demo, item } = await load(params);
  if (!item) notFound();
  return <CountryView country={item} multi={eds.filter((e) => e.edition).length > 1} demo={demo} currency={eds[0]?.model.currency} />;
}
