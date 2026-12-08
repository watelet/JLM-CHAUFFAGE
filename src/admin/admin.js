(() => {
  'use strict';
  const editorButton = document.getElementById('open-editor');
  const editorStatus = document.getElementById('editor-status');
  const statisticsLink = document.getElementById('statistics-link');
  const statisticsStatus = document.getElementById('statistics-status');
  const publicationBar = document.getElementById('publication-status');
  const publicationReady = publicationBar ? import('/admin/publication-status.js').then(({createPublicationMonitor}) => {
    const label = document.getElementById('publication-status-label');
    const detail = document.getElementById('publication-status-detail');
    const retry = document.getElementById('publication-status-retry');
    const monitor = createPublicationMonitor({onChange:view => {
      label.textContent = view.label;
      detail.textContent = view.detail;
      publicationBar.dataset.state = view.state;
      retry.hidden = !view.retry;
    }});
    retry.onclick = async () => {
      retry.disabled = true;
      try { await monitor.refresh(); }
      finally { retry.disabled = false; }
    };
    const resize = () => document.documentElement.style.setProperty('--publication-status-height', `${publicationBar.getBoundingClientRect().height}px`);
    if (window.ResizeObserver) new ResizeObserver(resize).observe(publicationBar);
    resize();
    monitor.start();
    return monitor;
  }).catch(() => {
    document.getElementById('publication-status-detail').textContent = 'Le suivi de publication est indisponible. Rechargez la page pour réessayer.';
    return null;
  }) : Promise.resolve(null);
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

  async function fetchJson(url) {
    const response = await fetch(url, {cache:'no-store', credentials:'same-origin'});
    if (!response.ok) throw new Error('Configuration inaccessible.');
    return response.json();
  }
  function loadScript(src) {
    return new Promise((resolve,reject) => {
      const script = document.createElement('script');
      const timer = setTimeout(()=>reject(new Error('Délai de chargement dépassé.')),30000);
      script.src = src;
      script.onload = () => {clearTimeout(timer);resolve();};
      script.onerror = () => {clearTimeout(timer);reject(new Error('Chargement du logiciel impossible.'));};
      document.head.append(script);
    });
  }
  function waitForEditor() {
    return new Promise((resolve,reject) => {
      const root=document.getElementById('nc-root');
      if (root.childElementCount) return resolve();
      const observer=new MutationObserver(()=>{
        if(root.childElementCount){clearTimeout(timer);observer.disconnect();resolve();}
      });
      const timer=setTimeout(()=>{observer.disconnect();reject(new Error('L’éditeur ne s’est pas ouvert.'));},15000);
      observer.observe(root,{childList:true});
    });
  }
  function configureStatistics(runtime) {
    let target;
    try {target = new URL(runtime.matomoUrl);} catch { /* No configured statistics access. */ }
    if (target?.protocol==='https:' && !target.username && !target.password && !target.search && !target.hash) {
      statisticsLink.href=target.href;
      statisticsLink.hidden=false;
      statisticsStatus.textContent='Connexion à votre compte de statistiques requise.';
    } else statisticsStatus.textContent='L’accès aux statistiques n’est pas encore configuré.';
  }
  async function openEditor(runtime) {
    editorButton.disabled=true;
    editorButton.textContent='Ouverture de l’administration…';
    editorStatus.textContent='Chargement de l’éditeur et de la connexion sécurisée…';
    try {
      const config=await fetchJson('/admin/config.yml');
      if(config.backend?.name!=='turbo-github' || config.backend.turbo_site_id!==runtime.turboSiteId || config.backend.branch!=='main' || config.publish_mode!=='editorial_workflow') throw new Error('La configuration de publication ne correspond pas à celle du site.');
      window.CMS_MANUAL_INIT=true;
      await loadScript('/admin/vendor/decap-cms.js');
      const [{default:fr},{registerPreviews},{registerImageEditor},{createMediaResolver},mediaIndex]=await Promise.all([
        import('/admin/vendor/locale-fr.js'),
        import('/admin/previews.js'),
        import('/admin/image-editor.js'),
        import('/admin/media-resolver.js'),
        fetchJson('/admin/media-index.json')
      ]);
      if(!window.CMS || !fr || !window.h) throw new Error('Le logiciel d’administration est incomplet.');
      const publicationMonitor = await publicationReady;
      if (!publicationMonitor) throw new Error('Le suivi de publication est indisponible.');
      const locale = {...fr,ui:{...fr.ui,toast:{...fr.ui.toast,entryPublished:'Modifications enregistrées. Mise en ligne en cours.'}}};
      window.CMS.registerLocale('fr',locale);
      const resolveAsset=createMediaResolver(mediaIndex);
      registerImageEditor(window.CMS,window.h,{resolveAsset,createClass:window.createClass});
      registerPreviews(window.CMS,window.h,config,{resolveAsset});
      publicationMonitor.register(window.CMS,config);
      window.CMS.init({config:{...config,load_config_file:false}});
      await waitForEditor();
      document.body.classList.add('cms-open');
    } catch {
      document.body.classList.remove('cms-open');
      editorStatus.textContent='L’administration n’a pas pu être ouverte. Rechargez la page pour réessayer. Aucun changement de contenu n’a été envoyé.';
      editorStatus.classList.add('error');
      editorButton.textContent='Recharger la page';
      editorButton.disabled=false;
      editorButton.onclick=()=>window.location.reload();
    }
  }
  async function initialize() {
    try {
      const runtime=await fetchJson('/admin/runtime-config.json');
      configureStatistics(runtime);
      if(runtime.enabled!==true || !UUID.test(runtime.turboSiteId || '')) {
        editorStatus.textContent='L’accès sécurisé n’est pas encore activé. La connexion GitHub doit être finalisée avant toute modification.';
        return;
      }
      editorButton.disabled=false;
      editorStatus.textContent='Accès réservé au compte autorisé. Vos brouillons restent séparés du site publié.';
      editorButton.onclick=()=>openEditor(runtime);
    } catch {
      editorStatus.textContent='La configuration de l’administration est indisponible. Aucun accès d’édition n’a été ouvert.';
      editorStatus.classList.add('error');
      statisticsStatus.textContent='La configuration des statistiques est indisponible.';
    }
  }
  initialize();
})();
