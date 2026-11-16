'use strict';

const teams = {
  biratnagar: 'Biratnagar Kings',
  chitwan: 'Chitwan Rhinos',
  janakpur: 'Janakpur Bolts',
  karnali: 'Karnali Yaks',
  kathmandu: 'Kathmandu Gorkhas',
  lumbini: 'Lumbini Lions',
  pokhara: 'Pokhara Avengers',
  sudurpaschim: 'Sudurpaschim Royals',
};

const query = document.querySelector('#query');
const teamSelect = document.querySelector('#team');
const status = document.querySelector('#status');
const rosters = document.querySelector('#rosters');

function element(tag, text) {
  const el = document.createElement(tag);
  if (text) el.textContent = text;
  return el;
}

function publicLink(url, label) {
  const a = element('a', label);
  const address = new URL(url);
  if (address.protocol !== 'https:') throw new Error('Unexpected source URL');
  a.href = address.href;
  a.target = '_blank';
  a.rel = 'noreferrer';
  return a;
}

function photo(url, alt) {
  const img = element('img');
  img.alt = alt;
  img.loading = 'lazy';
  img.decoding = 'async';
  img.referrerPolicy = 'no-referrer';
  img.src = url;
  return img;
}

function playerCard(player) {
  const item = element('li');
  const profile = publicLink(player.url);
  const portrait = element('span');
  portrait.className = 'portrait';
  function missingPhoto() {
    const initials = player.name.split(/\s+/).slice(0, 2).map((word) => word[0]).join('');
    portrait.replaceChildren(element('b', initials), element('small', 'फोटो उपलब्ध छैन'));
  }
  if (player.image) {
    const img = photo(player.image, player.name);
    img.addEventListener('error', missingPhoto, { once: true });
    portrait.append(img);
  } else {
    missingPhoto();
  }
  profile.append(portrait, element('strong', player.name));
  if (player.role) profile.append(element('small', player.role));
  item.append(profile);
  if (player.image && player.source) {
    const source = publicLink(player.source, 'फोटोको स्रोत ↗');
    source.className = 'photo-source';
    item.append(source);
  }
  return item;
}

async function getData(filename) {
  const response = await fetch('./fullstack/lib/' + filename);
  if (!response.ok) throw new Error('Could not load squad data');
  return response.json();
}

function normalize(value) {
  return value.normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
}

async function init() {
  const [directory, media] = await Promise.all([
    getData('squad-directory.json'),
    getData('team-media.json'),
  ]);

  const groups = Object.entries(teams).map(([id, name]) => {
    teamSelect.add(new Option(name, id));
    const section = element('section');
    section.id = id;
    const header = element('header');
    const logo = photo(media[id].logo, name + ' logo');
    logo.className = 'logo';
    const title = element('div');
    title.append(element('h2', name), publicLink(media[id].source, 'टोलीको स्रोत ↗'));
    header.append(logo, title);
    const list = element('ul');
    const cards = directory.players.filter((player) => player.team === id).map((player) => {
      const card = playerCard(player);
      list.append(card);
      return { card, search: normalize(player.name) };
    });
    section.append(header, list);
    rosters.append(section);
    return { id, section, cards };
  });

  function filter() {
    const term = normalize(query.value);
    let total = 0;
    for (const group of groups) {
      const selected = !teamSelect.value || group.id === teamSelect.value;
      let matches = 0;
      for (const { card, search } of group.cards) {
        card.hidden = !selected || !search.includes(term);
        if (!card.hidden) matches++;
      }
      group.section.hidden = matches === 0;
      total += matches;
    }
    status.textContent = total ? total + ' खेलाडी देखाइएका छन्' : 'मिल्ने खेलाडी भेटिएनन्।';
  }

  const initial = location.hash.slice(1);
  if (Object.hasOwn(teams, initial)) teamSelect.value = initial;
  query.disabled = false;
  teamSelect.disabled = false;
  query.addEventListener('input', filter);
  teamSelect.addEventListener('change', filter);
  filter();
}

init().catch(() => {
  status.textContent = 'सूची लोड भएन। पृष्ठ फेरि खोल्नुहोस्।';
});
