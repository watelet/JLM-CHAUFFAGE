import { test } from 'node:test';
import assert from 'node:assert/strict';
import { home, service, contactPage, homeContent, contactContent, priority, registry, localLink, esc } from '../src/site.mjs';
import { usePreparedMedia } from './helpers/render-media.mjs';

usePreparedMedia();

// Rendering fixtures have explicit dimensions and do not require any
// particular illustration to remain in the editable production content.
const sectionImage = id => ({
  src: `/assets/editorial-fixture-${id}.png`, width: 80, height: 60,
  alt: `Illustration témoin ${id}`, caption: `Légende témoin ${id}`, fit: 'contain'
});
function sectionBody(html, id) {
  const content = html.match(new RegExp(`<section class="article-section" id="${id}">([\\s\\S]*?)<\\/section>`))?.[1];
  assert.ok(content, `La section ${id} doit rester présente`);
  return content;
}

test('Les photos d’accueil utilisent les médias préparés, leurs dimensions et leurs variantes', () => {
  const images = [...home(false).matchAll(/<img\b[^>]*>/g)].map(match => match[0]);
  assert.ok(images.length > 0);
  for (const image of images) {
    assert.match(image, /src="\/assets\/generated\/[a-zA-Z0-9_-]+-[a-f0-9]{16}-[1-9]\d{0,3}\.webp"/);
    for (const name of ['width', 'height']) {
      const dimension = Number(image.match(new RegExp(` ${name}="(\\d+)"`))?.[1]);
      assert.ok(Number.isInteger(dimension) && dimension > 0 && dimension <= 1600, image);
    }
    assert.match(image, / srcset="\/assets\/generated\/[^"]+" sizes="[^"]+"/);
  }
});

test('Une modification éditoriale est rendue comme du texte, jamais comme du HTML exécutable', () => {
  const previous = homeContent.hero.heading;
  try {
    homeContent.hero.heading = 'Titre modifié\n<script>alert("x")</script>';
    const html = home(false);
    assert.ok(html.includes('Titre modifié<br>&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;'));
    assert.ok(!html.includes('<script>alert("x")</script>'));
    assert.ok(html.includes('<link rel="canonical" href="https://www.jlm-chauffage.com/">'));
  } finally { homeContent.hero.heading = previous; }
  for (const href of ['javascript:alert(1)', '//external.invalid/', 'data:text/html,test', '/page-historique-modifiee']) {
    assert.throws(() => localLink(href), /non autorisé|non déclarée/);
  }
});

test('Réordonner les sections conserve leurs ancres et leurs propres illustrations', () => {
  const page = structuredClone(priority.find(page => page.path === '/climatisation'));
  for (const id of ['s1', 's2']) {
    const section = page.sections.find(section => section.id === id);
    assert.ok(section, `Ancre historique ${id} attendue`);
    section.heading = `Titre témoin ${id} & illustration`;
    section.images = [sectionImage(id)];
  }
  page.sections.reverse();
  const html = service(page, false);
  assert.ok(html.indexOf('id="s2"') < html.indexOf('id="s1"'));
  for (const [id, otherId] of [['s1', 's2'], ['s2', 's1']]) {
    const section = page.sections.find(section => section.id === id);
    const content = sectionBody(html, id);
    assert.ok(content.includes(`<h2>${esc(section.heading)}</h2>`));
    assert.ok(content.includes(`src="${section.images[0].src}"`));
    assert.ok(content.includes(`alt="${section.images[0].alt}"`));
    assert.ok(!content.includes(sectionImage(otherId).alt), 'Une illustration ne doit pas changer de section');
  }
  for (const id of registry.find(entry => entry.path === page.path).anchors) assert.ok(html.includes(`id="${id}"`));
});

test('Retirer la dernière photo conserve le texte et les ancres de la section', () => {
  const page = structuredClone(priority.find(page => page.path === '/climatisation'));
  const section = page.sections.find(section => section.id === 's2');
  section.heading = 'Section sans photo & toujours lisible';
  section.paragraphs = ['Le texte reste disponible après la suppression.'];
  section.images = [sectionImage('removed')];
  assert.ok(sectionBody(service(page, false), 's2').includes(section.images[0].alt));
  section.images = [];
  const html = service(page, false), content = sectionBody(html, 's2');
  assert.ok(content.includes(`<h2>${esc(section.heading)}</h2>`));
  assert.ok(content.includes(section.paragraphs[0]));
  assert.doesNotMatch(content, /<img\b|class="media-grid/);
  for (const id of registry.find(entry => entry.path === page.path).anchors) assert.ok(html.includes(`id="${id}"`));
});

test('Une galerie d’accueil vide reste un contenu publiable sans bloc photo vide', () => {
  const previous = homeContent.gallery;
  try {
    homeContent.gallery = { title: 'Galerie volontairement vide', intro: '', images: [] };
    const html = home(false);
    assert.doesNotMatch(html, /class="media-gallery\b/);
    assert.ok(html.includes('id="accueil"'));
    assert.ok(html.includes('<link rel="canonical" href="https://www.jlm-chauffage.com/">'));
  } finally { homeContent.gallery = previous; }
});

test('Les descriptions et légendes des photos restent du texte échappé', () => {
  const page = structuredClone(priority.find(page => page.path === '/climatisation'));
  const section = page.sections.find(section => section.id === 's2');
  const image = { ...sectionImage('escaping'), alt: 'Photo "<test>" & détail', caption: '<script>alert("photo")</script> & légende' };
  section.images = [image];
  const content = sectionBody(service(page, false), 's2');
  assert.ok(content.includes(`alt="${esc(image.alt)}"`));
  assert.ok(content.includes(`<figcaption>${esc(image.caption)}</figcaption>`));
  assert.doesNotMatch(content, /<script\b|<test>/);
});

test('Les messages administrables sont transmis au formulaire sans modifier ses identifiants techniques', () => {
  const previous = contactContent.messages.sending;
  try {
    contactContent.messages.sending = 'Patientez "<test>"';
    const html = contactPage(false);
    assert.ok(html.includes('&quot;sending&quot;:&quot;Patientez \\&quot;&lt;test&gt;\\&quot;&quot;'));
    assert.ok(html.includes('action="/api/contact.php" method="post"'));
    for (const name of ['nom', 'email', 'telephone', 'commune', 'besoin', 'message', 'website']) assert.ok(html.includes(`name="${name}"`));
    assert.ok(html.includes('value="chauffage"'));
    assert.ok(html.includes('value="autre"'));
  } finally { contactContent.messages.sending = previous; }
});
