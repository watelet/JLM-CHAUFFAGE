import { test } from 'node:test';
import assert from 'node:assert/strict';
import { home, service, contactPage, homeContent, contactContent, priority, registry, localLink } from '../src/site.mjs';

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
  const original = page.sections.find(section => section.id === 's2');
  assert.ok(original.images?.length, 'section historique illustrée attendue');
  page.sections.reverse();
  const html = service(page, false);
  const content = html.match(/<section class="article-section" id="s2">([\s\S]*?)<\/section>/)?.[1];
  assert.ok(content?.includes(original.heading));
  assert.ok(content.includes(original.images[0].alt));
  for (const id of registry.find(entry => entry.path === page.path).anchors) assert.ok(html.includes(`id="${id}"`));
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
