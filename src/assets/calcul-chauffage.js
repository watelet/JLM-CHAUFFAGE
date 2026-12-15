
"use strict";
const module_reference=(()=>{
// Prix de repli du kit autonome, et premier état du fichier de références.
const seed={
 gas:{price:.169,period:'2026-12',url:'https://www.comparonslenergie.com/prix/prix-repere-gaz/2026-12/'},
 propane:{price:2288,period:'2026-10',url:'https://www.comparonslenergie.com/prix/evolution-prix-propane/'},
 oil:{price:1.4714,period:'2026-12-11',url:'https://www.comparonslenergie.com/chauffage/fioul/'},
 power:{product:'EDF Tarif Bleu Base 9 kVA hors abonnement',price:.1985,secondPrice:.1985,secondUrl:'https://selectra.info/energie/fournisseurs/edf/base',period:'2026-08-01',url:'https://particulier.edf.fr/content/dam/2-Actifs/Documents/Offres/Grille_prix_Tarif_Bleu.pdf#page=1'},
 logs:{price:92,period:'2025',url:'https://librairie.ademe.fr/index.php?controller=attachment&fichier=x.pdf&id_attachment=11792#page=5'},
 pellets:{price:397,period:'2026-T3',url:'https://www.propellet.fr/le-granule-de-bois/le-prix-du-granule/'}
};
const initialPrices=Object.fromEntries(Object.entries(seed).map(([k,r])=>[k,{...r,checked:'2026-12-15'}]));
const token='JLM_TARIFS_SEMAINE_V1';
const referenceYears=token.startsWith('%7B')?JSON.parse(decodeURIComponent(token)):{2026:initialPrices};
const referenceYear=Math.max(...Object.keys(referenceYears).map(Number));
const livePrices=referenceYears[referenceYear];
function periodLabel(s){
 if(s.length===4)return 'Année '+s;
 if(s.includes('-T'))return 'T'+s.at(-1)+' '+s.slice(0,4);
 return new Date((s.length===7?s+'-01':s)+'T12:00:00Z').toLocaleDateString('fr-FR',{year:'numeric',month:'short',day:s.length===7?undefined:'numeric',timeZone:'Europe/Paris'});
}

return {seed,initialPrices,referenceYears,referenceYear,livePrices,periodLabel};})();
const module_climat=(()=>{
// Sources des données et limites de l'estimation dans « Méthode et sources ».
// Par département : nom, zone 3CL, station, page source, DJU18, altitude en m,
// années complètes 2016–2025, département d'implantation de la station.
// Moyennes des données Météo-France via degres-jours.fr, relevées le 15/12/2026.
const stations={
 '01':["Ain","H1c","Ambérieu (Ain)","bourg-en-bresse-amberieu",2448,250,9,"01"],
 '02':["Aisne","H1a","Saint-Quentin","saint-quentin-st-quentin",2611,98,10,"02"],
 '03':["Allier","H1c","Montluçon-Vichy-Charmeil","montlucon-vichy-charmeil",2445,249,10,"03"],
 '04':["Alpes-de-Haute-Provence","H2d","Saint-Auban","manosque-st-auban",2081,458,10,"04"],
 '05':["Hautes-Alpes","H1c","Gap-Embrun","gap-embrun",2663,873,10,"05"],
 '06':["Alpes-Maritimes","H3","Nice","nice",1144,2,10,"06"],
 '07':["Ardèche","H2d","Lanas (Ardèche)","annonay-lanas-syn",1996,265,9,"07"],
 '08':["Ardennes","H1b","Charleville-Mézières","charleville-mezieres",2864,145,9,"08"],
 '09':["Ariège","H2c","Pamiers-St Girons","pamiers-st-girons",2153,414,10,"09"],
 '10':["Aube","H1b","Troyes-Barberey","troyes-barberey",2531,112,9,"10"],
 '11':["Aude","H3","Leucate (Aude)","narbonne-leucate",1253,42,9,"11"],
 '12':["Aveyron","H2c","Rodez-Aveyron","rodez-aveyron",2621,578,10,"12"],
 '13':["Bouches-du-Rhône","H3","Marseille-Marignane","marseille-marignane",1446,6,10,"13"],
 '14':["Calvados","H1a","Caen-Carpiquet","caen-carpiquet",2392,67,10,"14"],
 '15':["Cantal","H1c","Aurillac","aurillac",2758,632,10,"15"],
 '16':["Charente","H2b","Angoulême-Brie-Champniers","angouleme-brie-champniers",1993,124,10,"16"],
 '17':["Charente-Maritime","H2b","La Rochelle-Île de Ré","la-rochelle-ile-de-re",1804,20,10,"17"],
 '18':["Cher","H2b","Bourges","bourges",2273,161,10,"18"],
 '19':["Corrèze","H1c","Brive-la-Gaillarde","brive-la-gaillarde-brive",2034,115,10,"19"],
 '21':["Côte-d'Or","H1c","Dijon-Longvic","dijon-longvic",2533,219,10,"21"],
 '22':["Côtes-d'Armor","H2a","Saint-Brieuc","saint-brieuc-st-brieuc",2291,135,10,"22"],
 '23':["Creuse","H1c","Guéret-Saint-Laurent","gueret-st-laurent",2634,365,10,"23"],
 '24':["Dordogne","H2c","Périgueux-Bergerac","perigueux-bergerac",2055,49,10,"24"],
 '25':["Doubs","H1c","Besançon","besancon",2502,306,10,"25"],
 '26':["Drôme","H2d","Valence-Montélimar","valence-montelimar",1847,73,10,"26"],
 '27':["Eure","H1a","Évreux-Huest","evreux-huest",2493,138,10,"27"],
 '28':["Eure-et-Loir","H1a","Chartres","chartres",2444,155,10,"28"],
 '29':["Finistère","H2a","Brest-Guipavas","brest-guipavas",2243,92,10,"29"],
 '2A':["Corse-du-Sud","H3","Ajaccio","ajaccio",1234,5,10,"2A"],
 '2B':["Haute-Corse","H3","Bastia-Poretta","bastia-poretta",1228,10,10,"2B"],
 '30':["Gard","H3","Nîmes-Courbessac","nimes-courbessac",1517,59,10,"30"],
 '31':["Haute-Garonne","H2c","Toulouse-Blagnac","toulouse-blagnac",1747,151,10,"31"],
 '32':["Gers","H2c","Auch","auch",1928,122,10,"32"],
 '33':["Gironde","H2c","Bordeaux-Mérignac","bordeaux-merignac",1703,47,10,"33"],
 '34':["Hérault","H3","Montpellier-Méditerranée","montpellier-mediterranee",1482,1,10,"34"],
 '35':["Ille-et-Vilaine","H2a","Rennes-Saint-Jacques","rennes-st-jacques",2185,36,10,"35"],
 '36':["Indre","H2b","Châteauroux-Déols","chateauroux-deols",2350,158,10,"36"],
 '37':["Indre-et-Loire","H2b","Tours","tours",2195,108,10,"37"],
 '38':["Isère","H1c","Grenoble-Le Versoud","grenoble-le-versoud",2311,220,10,"38"],
 '39':["Jura","H1c","Dole-Tavaux","dole-tavaux-sa",2471,195,10,"39"],
 '40':["Landes","H2c","Mont-de-Marsan","mont-de-marsan",1846,59,10,"40"],
 '41':["Loir-et-Cher","H2b","Blois","blois",2373,119,10,"41"],
 '42':["Loire","H1c","Saint-Étienne-Bouthéon","saint-etienne-st-etienne-boutheon",2512,395,10,"42"],
 '43':["Haute-Loire","H1c","Le Puy-en-Velay-Loudes","le-puy-en-velay-loudes",3155,831,10,"43"],
 '44':["Loire-Atlantique","H2b","Nantes-Atlantique","nantes-atlantique",2044,26,10,"44"],
 '45':["Loiret","H1b","Orléans","orleans",2426,123,10,"45"],
 '46':["Lot","H2c","Gourdon","cahors-gourdon",2091,260,10,"46"],
 '47':["Lot-et-Garonne","H2c","Agen-La Garenne","agen-la-garenne",1877,58,10,"47"],
 '48':["Lozère","H2d","Mende","mende",2984,932,10,"48"],
 '49':["Maine-et-Loire","H2b","Beaucouzé (Angers)","angers-beaucouze",2104,50,10,"49"],
 '50':["Manche","H2a","Cherbourg-Gonneville","cherbourg-en-cotentin-gonneville",2426,134,10,"50"],
 '51':["Marne","H1b","Reims-Prunay","reims-prunay",2657,95,10,"51"],
 '52':["Haute-Marne","H1b","Saint-Dizier","saint-dizier-st-dizier",2455,139,10,"52"],
 '53':["Mayenne","H2b","Laval-Etronnier","laval-etronnier",2279,100,10,"53"],
 '54':["Meurthe-et-Moselle","H1b","Nancy-Essey","nancy-essey",2633,212,10,"54"],
 '55':["Meuse","H1b","Septsarges","septsarges",2777,293,10,"55"],
 '56':["Morbihan","H2a","Lorient-Lann-Bihoué","lorient-lann-bihoue",2141,45,10,"56"],
 '57':["Moselle","H1b","Metz-Nancy-Lorraine","metz-nancy-lorraine",2671,260,10,"57"],
 '58':["Nièvre","H1b","Nevers-Marzy","nevers-marzy",2507,175,10,"58"],
 '59':["Nord","H1a","Lille-Lesquin","lille-lesquin",2443,47,10,"59"],
 '60':["Oise","H1a","Beauvais-Tillé","beauvais-tille",2622,89,10,"60"],
 '61':["Orne","H1a","Alençon","alencon",2469,143,10,"61"],
 '62':["Pas-de-Calais","H1a","Calais-Marck","calais-marck",2398,2,9,"62"],
 '63':["Puy-de-Dôme","H1c","Clermont-Ferrand-Auvergne","clermont-ferrand-auvergne",2284,331,10,"63"],
 '64':["Pyrénées-Atlantiques","H2c","Pau-Pyrénées","pau-pyrenees",1790,183,10,"64"],
 '65':["Hautes-Pyrénées","H2c","Tarbes-Lourdes-Pyrénées","tarbes-lourdes-pyrenees",2067,360,10,"65"],
 '66':["Pyrénées-Orientales","H3","Perpignan","perpignan",1283,42,10,"66"],
 '67':["Bas-Rhin","H1b","Strasbourg-Entzheim","strasbourg-entzheim",2514,150,10,"67"],
 '68':["Haut-Rhin","H1b","Colmar-Meyenheim (Mulhouse)","mulhouse-colmar-meyenheim",2564,207,10,"68"],
 '69':["Rhône","H1c","Lyon-Bron","lyon-bron",2127,202,10,"69"],
 '70':["Haute-Saône","H1b","Vesoul-Luxeuil","vesoul-luxeuil",2736,271,10,"70"],
 '71':["Saône-et-Loire","H1c","Mâcon (Saône-et-Loire)","chalon-sur-saone-macon",2280,219,10,"71"],
 '72':["Sarthe","H2b","Le Mans","le-mans",2150,51,10,"72"],
 '73':["Savoie","H1c","Chambéry-Aix","chambery-aix",2404,235,10,"73"],
 '74':["Haute-Savoie","H1c","Annecy-Meythet","annecy-meythet",2636,455,10,"74"],
 '75':["Paris","H1a","Paris-Montsouris","montsouris",2050,75,10,"75"],
 '76':["Seine-Maritime","H1a","Le Havre-Octeville","le-havre-octeville",2294,90,10,"76"],
 '77':["Seine-et-Marne","H1a","Melun-Villaroche","melun",2399,91,10,"77"],
 '78':["Yvelines","H1a","Villacoublay (Versailles)","villacoublay",2392,174,10,"78"],
 '79':["Deux-Sèvres","H2b","Niort","niort",2065,57,10,"79"],
 '80':["Somme","H1a","Amiens-Meaulte","amiens-meaulte",2615,107,10,"80"],
 '81':["Tarn","H2c","Albi","albi",1940,172,10,"81"],
 '82':["Tarn-et-Garonne","H2c","Montauban","montauban",1890,106,10,"82"],
 '83':["Var","H3","Hyères (Toulon)","hyeres",1296,2,10,"83"],
 '84':["Vaucluse","H2d","Avignon","avignon",1764,34,10,"84"],
 '85':["Vendée","H2b","La Roche-sur-Yon","la-roche-sur-yon",2130,88,10,"85"],
 '86':["Vienne","H2b","Poitiers-Biard","poitiers-biard",2223,125,10,"86"],
 '87':["Haute-Vienne","H1c","Limoges-Bellegarde","limoges-bellegarde",2317,402,10,"87"],
 '88':["Vosges","H1b","Épinal","epinal",2824,317,10,"88"],
 '89':["Yonne","H1b","Auxerre-Perrigny","auxerre-perrigny",2412,152,10,"89"],
 '90':["Territoire de Belfort","H1b","Belfort-Dorans","belfort-dorans",2741,401,10,"90"],
 '91':["Essonne","H1a","Paris - Orly (Évry-Courcouronnes)","orly",2246,86,10,"91"],
 '92':["Hauts-de-Seine","H1a","Paris-Montsouris","montsouris",2050,75,10,"75"],
 '93':["Seine-Saint-Denis","H1a","Le Bourget","bourget",2237,49,10,"95"],
 '94':["Val-de-Marne","H1a","Paris-Montsouris","montsouris",2050,75,10,"75"],
 '95':["Val-d'Oise","H1a","Le Bourget","bourget",2237,49,10,"95"]
};
// Annexe 1, §18.2, cas général. Cumul mensuel DH19 pour chaque tranche
// d’altitude et somme des (40 - température eau froide) × jours d’occupation.
// §16.1, heures annuelles d’éclairage par zone. null = tranche non publiée.
const zones=['H1a','H1b','H1c','H2a','H2b','H2c','H2d','H3'];
const dh=[[60585.1,60089.9,57673,57385.6,55905.9,49648.4,55139.1,39485.9],[78705.8,75615.8,72333.6,70105.2,69935.7,61422,67925.2,48956.6],[null,90324.1,86616.4,null,null,76577.8,82297.5,64117.7]];
const water=[[10051.5,10190.2,9875.1,9667.5,9707.9,9085.6,8793.8,8468.4],[10767.5,10906.2,10591.1,10383.5,10423.9,9801.6,9509.8,9184.4],[null,11622.2,11307.1,null,null,10517.6,10225.8,9900.4]];
const hours=[1500,1445,1476,1500,1531,1566,1566,1506];
const band=m=>m>=800?2:m>=400?1:0;
function climate(home){
 const postal=String(home.postal??'54000').trim();
 if(!/^\d{5}$/.test(postal))throw new RangeError('Indiquez les 5 chiffres du code postal.');
 const prefix=postal.slice(0,2);
 if(prefix!=='20'&&!Object.hasOwn(stations,prefix))throw new RangeError('Estimation limitée à la France métropolitaine, Corse comprise.');
 const dep=home.department||prefix;
 if(prefix==='20'&&!['2A','2B'].includes(dep))throw new RangeError('Précisez le département en Corse.');
 if(!Object.hasOwn(stations,dep))throw new RangeError('Département inconnu.');
 const [name,zone,station,path,normal,stationAlt,count,stationDept]=stations[dep];
 const idx=zones.indexOf(zone);
 const customAlt=home.altitude!=null&&home.altitude!=='';
 const altitude=customAlt?Number(home.altitude):stationAlt;
 if(!Number.isInteger(altitude)||altitude< -10||altitude>4809)throw new RangeError('Altitude attendue entre −10 et 4 809 m.');
 const custom=home.dju!=null&&home.dju!=='';
 if(custom&&(!Number.isInteger(+home.dju)||+home.dju<1||+home.dju>10000))throw new RangeError('Indiquez de 1 à 10 000 degrés-jours.');
 const missing=!dh[band(altitude)][idx];
 const level=missing?band(stationAlt):band(altitude);
 const multiplier=dh[level][idx]/dh[band(stationAlt)][idx];
 const dju=custom?Number(home.dju):Math.round(normal*multiplier);
 return {postal,dep,name,zone,station,stationDept,normal,stationAlt,count,customAlt,altitude,dju,custom,missing,
   adjusted:!custom&&multiplier!==1,source:'https://degres-jours.fr/dju/'+path,
   hotWaterBase:water[level][idx]*1.163*56/1000,light:hours[idx]*.9*1.4/1000};
}

return {stations,climate};})();
const module_logement=(()=>{
const {climate}=module_climat;
// Estimation de chauffage seul. Les U et les débits sont des hypothèses
// de simulation documentées dans l'interface, pas une exécution de 3CL.
// Unités : m², m, W/(m².K), volumes/h, degrés-jours en base 18 °C.

const sample = Object.freeze({type:'house',area:100,year:1985,levels:'one',position:'middle',
  windows:'auto',walls:'auto',attic:'auto',postal:'54000',department:'',altitude:'',dju:''});
const profiles = [
  // Année de début, U murs, U plafond, Uw, U sol équivalent, débit d'air
  [1000,2,1.45,4.9,0.50,0.80],
  [1975,1,0.50,4.9,0.40,0.75],
  [1978,1,0.50,2.7,0.38,0.70],
  [1983,0.80,0.30,2.7,0.32,0.65],
  [1989,0.50,0.25,2.7,0.32,0.60],
  [2001,0.40,0.23,2,0.22,0.55],
  [2006,0.36,0.20,1.5,0.21,0.50],
  [2013,0.23,0.14,1.4,0.18,0.40]
];
const bare={walls:2,attic:1.45,windows:4.9};
const insulated={walls:0.40,attic:0.23,windows:2.0};
const currentYear=()=>new Date().getFullYear();
const hasRoof=h=>h.type==='house'||h.position==='top'||h.position==='both';
const hasFloor=h=>h.type==='house'||h.position==='ground'||h.position==='both';
const validYear=v=>Number.isInteger(v)&&v>=1000&&v<=currentYear();
const validArea=v=>Number.isFinite(v)&&v>=1&&v<=1000;
function estimate(h){
  if(!validArea(h.area)||!validYear(h.year)||!['house','flat'].includes(h.type)
    ||!['one','two'].includes(h.levels)||!['ground','middle','top','both'].includes(h.position)
    ||!['walls','attic','windows'].every(k=>['yes','no','auto'].includes(h[k])))throw new RangeError('Description du logement');
  const profile=profiles.filter(([year])=>h.year>=year).at(-1);
  const [,walls,attic,windows,floor,air]=profile;
  const u={walls,attic,windows,floor};
  for(const key of ['walls','windows','attic']){
    if(h[key]==='yes')u[key]=Math.min(insulated[key],u[key]);
    if(h[key]==='no')u[key]=bare[key];
  }
  const house=h.type==='house';
  const levels=house&&h.levels==='two'?2:1;
  const footprint=h.area/levels;
  const grossWall=Math.sqrt(footprint)*(house?4:2)*2.5*levels;
  const glazing=Math.min(0.15*h.area,0.4*grossWall);
  const surfaces={walls:grossWall-glazing,windows:glazing,attic:hasRoof(h)?footprint:0,floor:hasFloor(h)?footprint:0};
  const transmission=Object.entries(surfaces).reduce((total,[k,s])=>total+s*u[k],0);
  const ventilation=0.34*h.area*2.5*air;
  const loss=1.1*transmission+ventilation;
  const local=climate(h);
  const raw=loss*local.dju*24/1000;
  const heat=Math.max(100,Math.round(raw/100)*100);
  return {heat,raw,loss,local,transmission,ventilation,u,air,surfaces,perM2:Math.round(raw/h.area)};
}

return {sample,profiles,bare,insulated,currentYear,hasRoof,hasFloor,validYear,validArea,estimate};})();
const module_model=(()=>{
const {sample,estimate}=module_logement;
const {livePrices,periodLabel}=module_reference;
// France continentale. Les références datées et le périmètre figurent dans index.html.
// Facteurs en g/kWh d'énergie finale (PCI pour les combustibles).
const factors = Object.freeze({
  fuel:  {direct:268, life:324}, // 74,52 kg CO2/GJ × 3,6, valeur arrondie
  gas:   {direct:201, life:239}, // env. 55,88 t CO2/TJ × 3,6, valeur arrondie
  bio:   {direct:0,   life:41.7}, // CO2 biogénique de la combustion suivi séparément
  power: {direct:0,   life:79},
  propane:{direct:227.16,life:272},     // GPL, 63,1 kg CO2/GJ × 3,6
  wood:{direct:0,biogenic:348.48,life:30} // bois, 96,8 kg CO2/GJ × 3,6

});
const defaults = Object.freeze({heat:estimate(sample).heat,scop:3.6,share:70,bio:3.8,oilEff:70,gasEff:80,condEff:98,propaneEff:92,logsEff:75,pelletsEff:88});
const specs={
  heat: [1,1000000,1], scop:[1,6,0.1], share:[0,100,1], bio:[0,100,0.1],
  oilEff:[40,100,1], gasEff:[40,100,1], condEff:[60,110,1],
  propaneEff:[40,110,1], logsEff:[20,100,1], pelletsEff:[40,100,1]
};
const ids=['oil','gas','cond','hybrid','pump','electric','propane','logs','pellets'];
// Prix TTC dans l'unité d'achat. Le facteur transforme les kWh consommés en unités facturées.
const products={
 gas:{label:'Gaz naturel',unit:'€/kWh PCS',mult:1.11,digits:4},
 propane:{label:'Propane en citerne',unit:'€/tonne',mult:1/12780,digits:2},
 oil:{label:'Fioul domestique',unit:'€/litre',mult:1/9.97,digits:4},
 power:{label:'Électricité sans PAC',unit:'€/kWh',mult:1,digits:4},
 pac:{label:'Électricité avec PAC',unit:'€/kWh',mult:1,digits:4},
 logs:{label:'Bois bûche',unit:'€/stère',mult:1/2000,digits:2},
 pellets:{label:'Granulés en vrac',unit:'€/tonne',mult:1/4600,digits:2}
};
const rates=Object.freeze(Object.fromEntries(Object.entries(products).map(([k,r])=>{
 const source=livePrices[k==='pac'?'power':k];
 return [k,{...r,...source,date:periodLabel(source.period)}];
})));
const tariffDefaults=Object.freeze(Object.fromEntries(Object.entries(rates).map(([k,r])=>[k,r.price])));
function parseTariff(k,raw){
 const clean=raw.trim().replace(/[\s\u202f\u00a0]/g,'').replace(',','.');
 if(!/^\d+([.]\d+)?$/.test(clean)||!Object.hasOwn(rates,k))return null;
 const n=Number(clean);
 return (clean.split('.')[1]?.length||0)<=rates[k].digits&&n<=(rates[k].digits===4?99:99999)?n:null;
}
function valid(key,value){
  const [min,max,step]=specs[key];
  return Number.isFinite(value)&&value>=min&&value<=max&&Math.abs(Math.round(value/step)-value/step)<1e-6;
}
function parse(key,raw){
  const value=raw.trim().replace(/[\s\u202f\u00a0]/g,'').replace(',','.');
  if(!/^\d+(\.\d+)?$/.test(value))return null;
  const number=Number(value);
  return valid(key,number)?number:null;
}
const existingSystems=ids;
function simulate(params,current='',tariffs=tariffDefaults){
  for(const key of Object.keys(rates)){
    if(!Number.isFinite(tariffs[key])||parseTariff(key,String(tariffs[key]))===null)throw new RangeError(key);
  }
  if(current!==''&&!existingSystems.includes(current))throw new RangeError('Chauffage actuel');
  for(const key of Object.keys(defaults)){
    const v=params[key];
    // Le calcul inverse d'une facture peut donner un besoin et une part PAC fractionnaires.
    const exact=key==='heat'||key==='share';
    if(exact?(!Number.isFinite(v)||v<specs[key][0]||v>specs[key][1]):!valid(key,v))throw new RangeError(key);
  }
  const {heat,scop,share,bio,oilEff,gasEff,condEff}=params;
  const coverage=share/100, green=bio/100;
  const mix={
    direct:(1-green)*factors.gas.direct,
    life:(1-green)*factors.gas.life+green*factors.bio.life,
    biogenic:green*factors.gas.direct
  };
  function row(id,energies){
    const {oil=0,gas=0,propane=0,logs=0,pellets=0}=energies;
    const power=(energies.power||0)+(energies.pac||0),wood=logs+pellets;
    const direct=(oil*factors.fuel.direct+gas*mix.direct+propane*factors.propane.direct)/1000;
    const biogenic=(gas*mix.biogenic+wood*factors.wood.biogenic)/1000;
    const life=(oil*factors.fuel.life+gas*mix.life+power*factors.power.life+propane*factors.propane.life+wood*factors.wood.life)/1000;
    const purchases=Object.entries(energies).filter(([,kwh])=>kwh>0).map(([key,kwh])=>{
      const units=kwh*rates[key].mult;
      return {key,kwh,units,cost:units*tariffs[key]};
    });
    const cost=purchases.reduce((sum,c)=>sum+c.cost,0);
    const consumed=purchases.reduce((sum,c)=>sum+c.kwh,0);
    return {id,oil,gas,power,propane,logs,pellets,direct,biogenic,life,purchases,cost,consumed,produced:heat};
  }
  const cond=heat/(condEff/100), pump=heat/scop;
  const rows=[
    row('oil',{oil:heat/(oilEff/100)}),
    row('gas',{gas:heat/(gasEff/100)}),
    row('cond',{gas:cond}),
    row('hybrid',{gas:cond*(1-coverage),pac:pump*coverage}),
    row('pump',{pac:pump}),
    row('electric',{power:heat}),
    row('propane',{propane:heat/(params.propaneEff/100)}),
    row('logs',{logs:heat/(params.logsEff/100)}),
    row('pellets',{pellets:heat/(params.pelletsEff/100)})
  ];
  if(current)rows.unshift(...rows.splice(rows.findIndex(r=>r.id===current),1));
  return {mix,rows};
}
function compare(rows,scope,base) {
  if(!['life','direct'].includes(scope)||(base!==''&&!rows.some(r=>r.id===base)))throw new RangeError('Comparaison');
  const current=rows.find(row=>row.id===base);
  const ref=current?current[scope]:null;
  const series=rows.map(row=>{
    const value=row[scope];
    const change=ref===null||ref===0?null:(value-ref)*100/ref;
    return {...row,value,change,costDiff:current?row.cost-current.cost:null,saved:ref===null?null:ref-value};
  });
  const best=series.reduce((a,b)=>a.value<b.value?a:b);
  return {series,ref,best,maximum:Math.max(...series.map(r=>r.value))};
}

return {factors,defaults,specs,ids,rates,tariffDefaults,parseTariff,valid,parse,existingSystems,simulate,compare};})();
const module_dpe=(()=>{
const {climate}=module_climat;
// Seuils de l’annexe 5 de l'arrêté du 31 mars 2021 modifié.
// Indices de 8 à 40 m², paires énergie primaire / GES pour A à F.
// Montagne : +60/+10 et +80/+10 pour E et F respectivement.
const limits=[
 [146,11,186,16,386,44,505,68,622,90,739,122],
 [134,11,174,16,355,42,464,65,574,87,685,118],
 [124,10,164,15,329,40,428,62,533,84,640,115],
 [117,10,157,15,311,39,403,61,503,82,607,113],
 [112,9,152,14,296,38,381,59,478,81,578,111],
 [108,9,148,14,283,37,363,58,456,79,554,110],
 [104,9,144,14,273,37,348,58,437,78,532,108],
 [100,8,140,13,263,36,333,56,421,76,514,107],
 [97,8,137,13,255,35,325,55,412,76,504,106],
 [95,8,135,13,248,35,318,55,404,75,496,105],
 [92,8,132,13,241,34,311,54,397,75,489,105],
 [90,8,130,13,235,34,305,54,390,74,482,105],
 [88,8,128,13,230,34,300,54,385,74,476,104],
 [87,8,127,13,225,33,295,53,380,74,471,104],
 [85,7,125,12,221,33,291,53,375,73,466,103],
 [84,7,124,12,217,33,287,53,371,73,462,103],
 [82,7,122,12,214,33,284,53,367,73,458,103],
 [81,7,121,12,210,32,280,52,363,73,454,103],
 [80,7,120,12,207,32,277,52,360,72,451,103],
 [79,7,119,12,204,32,274,52,357,72,447,102],
 [78,7,118,12,202,32,272,52,354,72,444,102],
 [77,7,117,12,199,32,269,52,351,72,442,102],
 [76,7,116,12,197,32,267,52,349,72,439,102],
 [76,7,116,12,195,31,265,51,346,72,437,102],
 [75,7,115,12,193,31,263,51,344,71,434,101],
 [74,7,114,12,191,31,261,51,342,71,432,101],
 [74,7,114,12,189,31,259,51,340,71,430,101],
 [73,7,113,12,188,31,258,51,338,71,428,101],
 [72,7,112,12,186,31,256,51,337,71,427,101],
 [72,7,112,12,185,31,255,51,335,71,425,101],
 [71,7,111,12,183,31,253,51,333,71,423,101],
 [71,7,111,12,182,31,252,51,332,71,422,101],
 [70,6,110,11,180,30,250,50,330,70,420,100]
];
const dpeDefaults=Object.freeze({water:'tank',waterKwh:null,aux:250,cooling:0});
const waterTypes={
 tank:['Ballon électrique',.75,.065,true],thermo:['Chauffe-eau thermodynamique',2.2,.065,true],
 gas:['Gaz naturel',.8,.227,false],oil:['Fioul',.75,.324,false],
 propane:['Propane',.8,.272,false],wood:['Bois',.7,.03,false]
};
function primaryFactor(date=new Date()){
 const y=Number(new Intl.DateTimeFormat('fr-FR',{year:'numeric',timeZone:'Europe/Paris'}).format(date));
 return y>=2027?1.7:y>=2026?1.9:2.3;
}
function boundaries(area,zone,altitude){
 if(!(Number.isFinite(area)&&area>0))throw new RangeError('Surface');
 const index=Math.max(8,Math.min(area,40))-8;
 const a=limits[Math.floor(index)],b=limits[Math.ceil(index)];
 const flat=a.map((v,i)=>v+(b[i]-v)*(index%1));
 // Limite basse de la tranche haute pour la simulation.
 if(altitude>=800&&['H1b','H1c','H2d'].includes(zone)){
   flat[8]+=60;flat[9]+=10;flat[10]+=80;flat[11]+=10;
 }
 return {energy:flat.filter((_,i)=>!(i%2)),carbon:flat.filter((_,i)=>i%2)};
}
function grade(value,thresholds){
 if(!Number.isFinite(value)||value<0)throw new RangeError('Indicateur DPE');
 const at=thresholds.findIndex(limit=>Math.floor(value+1e-10)<limit);
 return at<0?'G':'ABCDEFG'[at];
}
function occupancy({type,area}){
 const house=type==='house',pivot=house?70:50;
 const max=area<pivot?Math.max(1,1.75-.01875*(pivot-area)):area*(house ? .025 : .035);
 return max<1.75?max:1.75+.3*(max-1.75);
}
function otherUses(home,options=dpeDefaults,factor=primaryFactor()){
 const local=climate(home),area=home.area;
 if(!Object.hasOwn(waterTypes,options.water)||![options.aux,options.cooling,options.waterKwh??0].every(v=>Number.isFinite(v)&&v>=0&&v<=1000000))throw new RangeError('Usages complémentaires');
 const [device,eff,co2,elec]=waterTypes[options.water];
 const demand=local.hotWaterBase*occupancy(home);
 const automatic=demand/eff;
 const water=options.waterKwh??automatic;
 const item=(name,quantity,electric,kg)=>({name,quantity,energy:quantity*(electric?factor:1),carbon:quantity*kg});
 const extras=[item('Eau chaude',water,elec,co2),item('Éclairage',area*local.light,true,.069),
   item('Auxiliaires',options.aux,true,.064),item('Climatisation',options.cooling,true,.064)];
 return {area,factor,local,automatic,device,extras,limits:boundaries(area,local.zone,local.altitude)};
}
function dpe(row,context){
 const {area,factor,extras,limits}=context;
 const {gas,propane,logs,pellets,oil,power}=row;
 const heating={name:'Chauffage',quantity:row.consumed,
  energy:gas+propane+logs+pellets+oil+factor*power,
  carbon:.227*gas+.272*propane+.03*(logs+pellets)+.324*oil+.079*power};
 const uses=[heating,...extras];
 const intensity=k=>Math.floor(uses.reduce((n,r)=>n+r[k],0)/area+1e-10);
 const energy=intensity('energy'),carbon=intensity('carbon');
 const e=grade(energy,limits.energy),g=grade(carbon,limits.carbon);
 return {uses,energy,carbon,e,g,letter:e>g?e:g};
}

return {dpeDefaults,waterTypes,primaryFactor,boundaries,grade,occupancy,otherUses,dpe};})();
