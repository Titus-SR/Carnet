/* Données : exercices, muscles, programmes, tests */
/* ---------- Exercices ---------- */
const EXL=[
['squat','Squat barre','Jambes','barre',180,['Pieds largeur d’épaules, pointes un peu ouvertes','Inspire et bloque le ventre avant de descendre','Genoux dans l’axe des pieds, poids sur le milieu du pied','Descends au moins à la parallèle, dos neutre'],['goblet','presse','hack']],
['goblet','Goblet squat','Jambes','halt',120,['Haltère contre la poitrine, coudes sous l’haltère','Descends entre les jambes, buste droit','Pousse le sol, genoux vers l’extérieur'],['squat','presse']],
['presse','Presse à cuisses','Jambes','mach',150,['Bas du dos collé au dossier','Descends à ~90° sans décoller les fesses','Ne verrouille pas les genoux en haut'],['hack','goblet']],
['hack','Hack squat','Jambes','mach',150,['Dos plaqué contre le dossier','Pieds plus hauts = moins de stress sur les genoux','Contrôle la descente'],['presse','goblet']],
['rdl','Soulevé de terre roumain','Ischios','barre',150,['Barre collée aux cuisses tout le long','Pousse les hanches en arrière, genoux légèrement fléchis','Dos neutre, arrête quand les ischios tirent','Remonte en serrant les fessiers'],['rdlh','legcurl','hipthrust']],
['rdlh','Roumain haltères','Ischios','halt',120,['Haltères le long des cuisses','Hanches en arrière, dos neutre','Remonte en serrant les fessiers'],['rdl','legcurl']],
['deadlift','Soulevé de terre','Dos / jambes','barre',180,['Barre au-dessus du milieu du pied','Dos neutre, épaules au-dessus de la barre','Pousse le sol, la barre frôle les tibias','Verrouille avec les fessiers, sans te pencher en arrière'],['trapbar','rdl']],
['trapbar','Soulevé trap bar','Dos / jambes','barre',180,['Centre-toi dans la barre','Hanches plus basses qu’au soulevé classique','Pousse le sol, dos neutre'],['deadlift','rdl']],
['bulgare','Fentes bulgares','Jambes','halt',90,['Pied arrière posé sur un banc','Descends à la verticale, genou avant au-dessus du pied','Buste un peu penché = plus de fessiers'],['fentes','presse']],
['fentes','Fentes marchées','Jambes','halt',90,['Grand pas, le genou arrière frôle le sol','Buste droit, pousse avec le talon avant'],['bulgare','presse']],
['legcurl','Leg curl','Ischios','mach',90,['Hanches plaquées','Retour contrôlé en 2-3 s'],['rdlh','rdl']],
['legext','Leg extension','Quadriceps','mach',90,['Dos contre le dossier','Marque 1 s en haut, descente contrôlée'],['presse','goblet']],
['hipthrust','Hip thrust','Fessiers','barre',120,['Haut du dos sur le banc, menton rentré','Monte jusqu’à aligner épaules, hanches et genoux','Serre les fessiers 1 s en haut'],['rdl','bulgare']],
['mollets','Mollets debout','Mollets','mach',75,['Étirement complet en bas','Pause 1 s en haut'],[]],
['bench','Développé couché','Pectoraux','barre',180,['Omoplates serrées et basses, pieds ancrés au sol','Barre sur le bas des pectoraux','Coudes à 45-70° du buste, jamais à 90°','Remonte en poussant légèrement vers les yeux'],['dbbench','chestpress','pompes']],
['dbbench','Développé couché haltères','Pectoraux','halt',150,['Omoplates serrées','Haltères au niveau de la poitrine, coudes à ~45°','Rapproche sans cogner en haut'],['bench','chestpress']],
['incline','Développé incliné haltères','Pectoraux','halt',120,['Banc à ~30°','Coudes sous les poignets','Descente contrôlée vers le haut des pecs'],['inclinebar','chestpress']],
['inclinebar','Développé incliné barre','Pectoraux','barre',150,['Banc à ~30°','Barre vers le haut des pectoraux','Omoplates serrées'],['incline','chestpress']],
['chestpress','Chest press machine','Pectoraux','mach',120,['Poignées à hauteur de poitrine','Omoplates serrées contre le dossier'],['dbbench','pompes']],
['pompes','Pompes','Pectoraux','pdc',90,['Corps gainé de la tête aux talons','Mains un peu plus larges que les épaules','Poitrine à un poing du sol, coudes à 45°'],['dbbench','chestpress']],
['dips','Dips','Pectoraux / triceps','pdc',120,['Épaules basses, loin des oreilles','Descends jusqu’à ~90° aux coudes','Buste penché = pectoraux, droit = triceps'],['triceps','chestpress']],
['ohp','Développé militaire','Épaules','barre',150,['Fessiers et abdos serrés, pas de cambrure','La barre part du haut de la poitrine','Recule la tête, puis avance-la sous la barre en haut'],['dbohp','shoulderpress']],
['dbohp','Développé épaules haltères','Épaules','halt',120,['Dos neutre, abdos serrés','Pousse au-dessus de la tête sans cambrer'],['ohp','shoulderpress']],
['shoulderpress','Shoulder press machine','Épaules','mach',120,['Poignées à hauteur des épaules','Dos collé au dossier'],['dbohp','ohp']],
['elev','Élévations latérales','Épaules','halt',75,['Coudes légèrement fléchis','Monte jusqu’à hauteur d’épaules, pas plus','Pas d’élan, descente contrôlée'],['elevcable']],
['elevcable','Élévations latérales poulie','Épaules','mach',75,['Poulie basse, bras légèrement fléchi','Monte jusqu’à hauteur d’épaule'],['elev']],
['facepull','Face pull','Arrière d’épaules','mach',75,['Corde à hauteur du visage','Tire vers le front en écartant les mains','Coudes hauts'],['elevcable']],
['tractions','Tractions','Dos','pdc',150,['Prise un peu plus large que les épaules','Commence en abaissant les épaules','Menton au-dessus de la barre, poitrine vers la barre','Redescends bras tendus, sans balancer'],['tractionsass','tirage']],
['tractionsass','Tractions assistées','Dos','mach',120,['Même mouvement que les tractions','Réduis l’assistance dès que 3 × 10 passent'],['tractions','tirage']],
['tirage','Tirage vertical (lat pulldown)','Dos','mach',120,['Poitrine sortie, buste légèrement en arrière','Tire la barre vers le haut de la poitrine','Coudes vers le bas et l’arrière'],['tractions','tractionsass']],
['rowbar','Rowing barre','Dos','barre',150,['Buste penché à ~45°, dos neutre','Tire la barre vers le nombril','Serre les omoplates en haut'],['rowhalt','rowcable']],
['rowhalt','Rowing haltère un bras','Dos','halt',90,['Main et genou sur le banc, dos plat','Tire le coude vers la hanche'],['rowbar','rowcable']],
['rowcable','Tirage horizontal poulie','Dos','mach',90,['Dos droit, ne te balance pas','Tire vers le ventre, omoplates serrées'],['rowhalt','rowbar']],
['curl','Curl haltères','Biceps','halt',75,['Coudes fixes contre le corps','Pas d’élan, descente lente'],['curlbar','curlcable']],
['curlbar','Curl barre EZ','Biceps','barre',75,['Coudes fixes','Pas de balancier du buste'],['curl','curlcable']],
['curlcable','Curl poulie','Biceps','mach',75,['Coudes fixes','Tension constante'],['curl','curlbar']],
['triceps','Extension triceps poulie','Triceps','mach',75,['Coudes fixes le long du corps','Tends complètement les bras en bas'],['skull','dips']],
['skull','Barre au front','Triceps','barre',90,['Coudes pointés vers le plafond','Descends la barre vers le front, en contrôle'],['triceps']],
['gainage','Gainage planche','Tronc','temps',60,['Coudes sous les épaules','Serre fessiers et abdos, bassin aligné','Respire normalement'],['abwheel','relevejambes']],
['abwheel','Roue abdominale','Tronc','pdc',75,['Commence à genoux','Bassin rentré, ne creuse pas le dos','Va seulement aussi loin que tu restes gainé'],['gainage','relevejambes']],
['relevejambes','Relevés de jambes suspendu','Tronc','pdc',75,['Suspendu, sans balancer','Enroule le bassin en montant les genoux ou les jambes'],['abwheel','gainage']],
['boxjump','Box jumps','Explosivité','pdc',90,['Élan des bras','Atterris en douceur, genoux fléchis','Redescends en marchant pour protéger les tendons'],['broadjump']],
['pecdeck','Pec deck (butterfly)','Pectoraux','mach',90,['Dos collé au dossier, poitrine sortie','Coudes légèrement fléchis et fixes','Serre 1 s au centre, retour contrôlé'],['cablefly','dbbench']],
['cablefly','Écarté poulie (vis-à-vis)','Pectoraux','mach',90,['Un pas en avant, buste légèrement penché','Bras en arc de cercle, coudes fixes','Croise un peu les mains au centre'],['pecdeck','dbbench']],
['revfly','Reverse fly machine','Arrière d’épaules','mach',75,['Poitrine contre le dossier','Bras presque tendus, écarte vers l’arrière','Pas d’élan, retiens la descente'],['facepull']],
['frontcable','Élévation frontale corde','Épaules','mach',75,['Poulie basse, corde entre les jambes','Monte jusqu’à hauteur des yeux','Pas de balancier du buste'],['elev']],
['elevmach','Élévations latérales machine','Épaules','mach',75,['Coudes contre les appuis','Monte jusqu’à hauteur d’épaules'],['elev','elevcable']],
['elevcoude','Élévations latérales coudes à 90°','Épaules','halt',75,['Coudes pliés à 90°','Monte les coudes à hauteur d’épaules'],['elev']],
['coupe','Coupe (exercice à préciser)','Épaules','halt',75,['Exercice non identifié dans tes notes : renomme-le ou remplace-le'],['elev']],
['preachermach','Curl pupitre machine','Biceps','mach',90,['Aisselles calées en haut du pupitre','Extension complète en bas','Contrôle la descente en 2-3 s'],['preacher','curlcable']],
['preacher','Curl pupitre haltère','Biceps','halt',90,['Bras bien calé sur le pupitre','Descends presque tendu, sans verrouiller'],['preachermach','preacherbar']],
['preacherbar','Curl pupitre barre','Biceps','barre',90,['Aisselles calées sur le pupitre','Descente lente, sans rebond'],['preachermach','preacher']],
['hammerrusse','Hammer russe','Biceps / avant-bras','halt',75,['Prise neutre, pouce vers le haut','Haltère monté parallèlement au corps','Coude fixe, pas d’élan'],['hammer','curl']],
['hammer','Curl marteau','Biceps / avant-bras','halt',75,['Prise neutre, pouce vers le haut','Coudes fixes contre le corps'],['hammerrusse','curl']],
['curlcableuni','Curl poulie un bras','Biceps','mach',75,['Coude fixe','Commence par le côté le plus faible'],['curlcable']],
['dipsmach','Dips machine','Triceps / pectoraux','mach',120,['Épaules basses','Coudes près du corps pour cibler les triceps','Amplitude complète'],['dips','triceps']],
['tricepscorde','Extension triceps corde','Triceps','mach',75,['Coudes fixes le long du corps','Écarte la corde en bas'],['triceps','tricepsinv']],
['tricepsinv','Extension triceps prise inversée','Triceps','mach',75,['Paumes vers le haut','Coudes fixes le long du corps'],['triceps','tricepscorde']],
['tricepsuni','Extension triceps poulie un bras','Triceps','mach',75,['Coude fixe contre le corps','Commence par le côté le plus faible'],['triceps']],
['katana','Extension triceps au-dessus de la tête (katana)','Triceps','mach',75,['Coude pointé vers le haut et fixe','Étirement complet derrière la tête','Tends le bras sans bouger l’épaule'],['skull','triceps']],
['rowvert','Tirage assis prise verticale (machine)','Dos','mach',120,['Poitrine contre l’appui','Tire les coudes vers le bas et l’arrière','Serre les omoplates en fin de mouvement'],['tirage','rowhoriz']],
['rowhoriz','Tirage assis prise horizontale (machine)','Dos','mach',120,['Poitrine contre l’appui','Tire les coudes vers l’arrière','Serre les omoplates en fin de mouvement'],['rowcable','rowvert']],
['rameurdiag','Rameur diagonal (machine)','Dos','mach',90,['Poitrine contre l’appui','Tire les coudes vers l’arrière'],['rowhoriz','rowhalt']],
['rowcouche','Rowing poitrine appuyée','Dos','mach',90,['Poitrine collée au banc incliné','Tire les coudes vers les hanches'],['rowhoriz','trow']],
['trow','Rowing T-bar','Dos','barre',120,['Buste penché, dos neutre','Tire vers le bas de la poitrine','Serre les omoplates'],['rowbar','rowhoriz']],
['shrug','Shrugs (trapèzes)','Trapèzes','mach',75,['Monte les épaules vers les oreilles','Pas de rotation des épaules','Pause 1 s en haut'],[]],
['lombaires','Extensions lombaires','Lombaires','pdc',75,['Charnière à la hanche, dos neutre','Monte jusqu’à l’alignement, sans hyperextension'],['rdl']],
['molletsassis','Mollets assis','Mollets','mach',60,['Étirement complet en bas','Pause 1 s en haut'],['mollets']],
['avantbras','Curl poignets (avant-bras)','Avant-bras','mach',60,['Avant-bras posés, seuls les poignets bougent','Amplitude complète'],[]],
['broadjump','Saut en longueur sans élan','Explosivité','pdc',90,['Élan des bras, pousse fort et loin','Atterris pieds parallèles, genoux fléchis'],['boxjump']]
];
const EX={};for(const [id,n,m,k,rest,cues,alt] of EXL)EX[id]={id,n,m,k,rest,cues,alt};
const LOWER=new Set(['squat','deadlift','rdl','trapbar','hipthrust','presse','hack']);
const KU={barre:'kg',halt:'kg',mach:'kg',pdc:'lest',temps:''};

const TPL={
2:[{name:'Full A',items:[['goblet',3,10,12],['dbbench',3,8,12],['tirage',3,10,12],['rdlh',3,10,12],['dbohp',2,10,12],['gainage',3,30,45]]},
   {name:'Full B',items:[['squat',3,8,10],['bench',3,8,10],['rowcable',3,10,12],['tractions',3,3,8],['fentes',2,10,12],['curl',2,10,12],['triceps',2,10,12]]}],
3:[{name:'Full A',items:[['squat',4,6,8],['bench',4,6,8],['rowbar',3,8,10],['elev',3,12,15],['curl',3,10,12],['gainage',3,40,60]]},
   {name:'Full B',items:[['rdl',3,8,10],['ohp',3,6,8],['tractions',4,5,8],['bulgare',3,8,10],['dips',3,8,12],['boxjump',3,5,5]]},
   {name:'Full C',items:[['presse',3,10,12],['incline',3,8,10],['tirage',3,10,12],['legcurl',3,10,12],['triceps',3,10,12],['facepull',3,12,15],['relevejambes',3,8,12]]}]
};
const TESTS=[
{id:'pompes',n:'Pompes en 1 min',u:'rép.',t:42,up:true},
{id:'abdos',n:'Redressements assis en 1 min',u:'rép.',t:42,up:true},
{id:'tractions',n:'Tractions (max)',u:'rép.',t:5,up:true},
{id:'sauts',n:'Sauts sur banc en 1 min',u:'sauts',t:23,up:true},
{id:'nage',n:'200 m nage',u:'temps',t:280,up:false,time:true},
{id:'course',n:'Course 5 km',u:'temps',t:null,up:false,time:true}
];
const GOALS={masse:'Prise de masse',hybride:'Masse + endurance',force:'Force',endurance:'Endurance / cardio',seche:'Perte de gras'};
const LEVELS={debutant:'Débutant',intermediaire:'Intermédiaire',avance:'Avancé'};

/* ---------- Muscles ---------- */
const DRAW=new Set(['gainage','relevejambes']),NOIMG=new Set(['rowvert','rowhoriz','elevmach','coupe']),IMGA={elevcoude:'elev'},SRC=(ex,n)=>NOIMG.has(ex)?'img/none.svg':'img/'+(IMGA[ex]||ex)+'-'+n+(DRAW.has(ex)?'.svg':'.jpg');
const CAP={gainage:['Bonne position','À éviter : bassin qui tombe']};
const MN={pecs:'Pectoraux',epaules:'Épaules (avant/côté)',arriere:'Arrière d’épaules',biceps:'Biceps',avantbras:'Avant-bras',abdos:'Abdominaux',obliques:'Obliques',quads:'Quadriceps',adduct:'Adducteurs',mollets:'Mollets',traps:'Trapèzes',dorsaux:'Grand dorsal',dos:'Milieu du dos',lombaires:'Lombaires',triceps:'Triceps',fessiers:'Fessiers',ischios:'Ischio-jambiers'};
const MUS={squat:['quads fessiers','adduct ischios lombaires abdos'],goblet:['quads fessiers','adduct abdos'],presse:['quads fessiers','adduct ischios'],hack:['quads','fessiers adduct'],
rdl:['ischios fessiers','lombaires avantbras'],rdlh:['ischios fessiers','lombaires avantbras'],deadlift:['fessiers ischios lombaires','quads traps dorsaux avantbras'],trapbar:['quads fessiers','ischios lombaires traps'],
bulgare:['quads fessiers','adduct ischios'],fentes:['quads fessiers','adduct ischios mollets'],legcurl:['ischios','mollets'],legext:['quads',''],hipthrust:['fessiers','ischios'],mollets:['mollets',''],
bench:['pecs','epaules triceps'],dbbench:['pecs','epaules triceps'],incline:['pecs epaules','triceps'],inclinebar:['pecs epaules','triceps'],chestpress:['pecs','epaules triceps'],pompes:['pecs','epaules triceps abdos'],dips:['pecs triceps','epaules'],
ohp:['epaules','triceps traps abdos'],dbohp:['epaules','triceps traps'],shoulderpress:['epaules','triceps'],elev:['epaules','arriere traps'],elevcable:['epaules','arriere traps'],facepull:['arriere','dos traps'],
tractions:['dorsaux','biceps dos avantbras'],tractionsass:['dorsaux','biceps dos'],tirage:['dorsaux','biceps dos'],rowbar:['dos dorsaux','arriere biceps lombaires'],rowhalt:['dorsaux dos','biceps arriere'],rowcable:['dos','dorsaux biceps arriere'],
curl:['biceps','avantbras'],curlbar:['biceps','avantbras'],curlcable:['biceps','avantbras'],triceps:['triceps',''],skull:['triceps',''],
gainage:['abdos','obliques epaules'],abwheel:['abdos','dorsaux obliques'],relevejambes:['abdos','obliques avantbras'],boxjump:['quads fessiers','mollets ischios'],broadjump:['quads fessiers','mollets ischios'],
pecdeck:['pecs','epaules'],cablefly:['pecs','epaules'],revfly:['arriere','dos traps'],frontcable:['epaules',''],elevmach:['epaules','traps'],elevcoude:['epaules','traps'],coupe:['epaules',''],
preachermach:['biceps','avantbras'],preacher:['biceps','avantbras'],preacherbar:['biceps','avantbras'],hammerrusse:['biceps avantbras',''],hammer:['biceps avantbras',''],curlcableuni:['biceps','avantbras'],
dipsmach:['triceps pecs','epaules'],tricepscorde:['triceps',''],tricepsinv:['triceps',''],tricepsuni:['triceps',''],katana:['triceps',''],
rowvert:['dorsaux dos','biceps arriere'],rowhoriz:['dos dorsaux','biceps arriere'],rameurdiag:['dos dorsaux','biceps arriere'],rowcouche:['dos dorsaux','biceps arriere'],trow:['dos dorsaux','biceps lombaires'],
shrug:['traps',''],lombaires:['lombaires','fessiers ischios'],molletsassis:['mollets',''],avantbras:['avantbras','']};
const FR=[['epaules','<ellipse cx="30" cy="40" rx="8" ry="7"/>'],['pecs','<path d="M49 33Q36 31 31 40Q33 53 49 52Z"/>'],['biceps','<ellipse cx="26" cy="60" rx="5" ry="11"/>'],['avantbras','<ellipse cx="22" cy="84" rx="4.5" ry="12"/>'],
 ['abdos','<rect x="41" y="55" width="8" height="34" rx="3"/>'],['obliques','<path d="M40 56Q33 63 35 86L40 89Z"/>'],['quads','<ellipse cx="40" cy="120" rx="8.5" ry="22"/>'],['adduct','<path d="M49 103Q44 112 47 132L49 132Z"/>'],['mollets','<ellipse cx="39" cy="168" rx="5" ry="15"/>']];
const BK=[['traps','<path d="M49 24Q40 28 32 35L49 45Z"/>'],['arriere','<ellipse cx="30" cy="40" rx="8" ry="7"/>'],['triceps','<ellipse cx="26" cy="60" rx="5" ry="11"/>'],['avantbras','<ellipse cx="22" cy="84" rx="4.5" ry="12"/>'],
 ['dos','<path d="M49 39L38 43L46 57L49 57Z"/>'],['dorsaux','<path d="M45 47Q32 48 34 62Q38 76 47 81Z"/>'],['lombaires','<rect x="42" y="78" width="7" height="14" rx="2"/>'],['fessiers','<ellipse cx="40" cy="102" rx="9.5" ry="11"/>'],['ischios','<ellipse cx="40" cy="131" rx="8" ry="17"/>'],['mollets','<ellipse cx="39" cy="168" rx="6" ry="14"/>']];
const NEU='<circle cx="50" cy="13" r="10"/><rect x="45" y="22" width="10" height="8" rx="2"/><circle cx="21" cy="100" r="4"/><circle cx="79" cy="100" r="4"/><ellipse cx="40" cy="148" rx="5.5" ry="4"/><ellipse cx="60" cy="148" rx="5.5" ry="4"/><ellipse cx="39" cy="189" rx="6" ry="3.5"/><ellipse cx="61" cy="189" rx="6" ry="3.5"/>';

/* Aliments courants comptés à l'unité ou à la portion (valeurs moyennes arrondies, adulte) */
const FOODS=[
['Fruits','Pomme','1 pomme moyenne',80,0.4],['Fruits','Banane','1 banane',105,1.3],['Fruits','Orange','1 orange',65,1.2],['Fruits','Poire','1 poire',100,0.6],['Fruits','Clémentine','1 clémentine',35,0.6],['Fruits','Kiwi','1 kiwi',45,0.8],['Fruits','Raisin','1 grappe (bol)',100,1],['Fruits','Fraises','1 bol',50,1],['Fruits','Pêche / nectarine','1 fruit',60,1.4],['Fruits','Abricot','1 abricot',17,0.5],['Fruits','Mangue','½ mangue',100,1.4],['Fruits','Ananas','1 tranche',40,0.4],['Fruits','Avocat','½ avocat',160,2],['Fruits','Dattes','3 dattes',200,2],['Fruits','Fruits secs','1 poignée',90,1],
['Légumes','Carotte','1 carotte',25,0.6],['Légumes','Tomate','1 tomate',22,1],['Légumes','Concombre','½ concombre',20,1],['Légumes','Salade verte','1 assiette',20,1.5],['Légumes','Brocoli','1 portion',50,4],['Légumes','Haricots verts','1 portion',45,2.5],['Légumes','Poivron','1 poivron',30,1],['Légumes','Maïs','1 petite boîte',120,4],['Légumes','Soupe de légumes','1 bol',120,3],
['Plats','Kebab (pain)','1 kebab',700,35],['Plats','Kebab dürüm','1 dürüm',800,38],['Plats','Pizza','1 pizza entière',900,36],['Plats','Part de pizza','1 part (¼)',225,9],['Plats','Burger','1 burger',550,28],['Plats','Frites','1 portion moyenne',350,4],['Plats','Menu burger + frites','1 menu',1100,32],['Plats','Tacos français','1 tacos',900,40],['Plats','Wrap au poulet','1 wrap',500,28],['Plats','Sandwich jambon','1 sandwich',400,20],['Plats','Sandwich poulet','1 sandwich',450,25],['Plats','Hot-dog','1 hot-dog',300,11],['Plats','Pâtes bolognaise','1 assiette',650,30],['Plats','Pâtes carbonara','1 assiette',750,28],['Plats','Lasagne','1 part',550,30],['Plats','Risotto','1 assiette',600,15],['Plats','Sushis','1 pièce',45,2],['Plats','Poke bowl','1 bol',650,30],['Plats','Salade César','1 assiette',450,25],['Plats','Quiche','1 part',400,12],['Plats','Curry poulet + riz','1 assiette',700,35],['Plats','Nouilles sautées','1 boîte',650,20],
['Suisse','Rösti','1 assiette',450,6],['Suisse','Fondue','1 portion (repas)',1000,50],['Suisse','Raclette','1 repas',900,45],['Suisse','Birchermüesli','1 bol',350,10],['Suisse','Cervelas','1 cervelas',300,13],['Suisse','Saucisse à rôtir','1 saucisse',350,15],['Suisse','Älplermagronen','1 assiette',800,25],['Suisse','Tresse (Zopf)','1 tranche',160,5],['Suisse','Ragusa','1 barre',270,4],['Suisse','Ovomaltine','1 tasse au lait',200,9],
['Protéines','Œuf','1 œuf',75,6.5],['Protéines','Skyr nature','1 pot (150 g)',95,16],['Protéines','Yogourt nature','1 pot',90,5],['Protéines','Séré / fromage blanc','1 bol (200 g)',160,22],['Protéines','Shake protéiné (eau)','1 dose',120,24],['Protéines','Shake protéiné (lait)','1 dose',240,32],['Protéines','Barre protéinée','1 barre',200,20],['Protéines','Thon en boîte','1 boîte égouttée',160,35],['Protéines','Blanc de poulet','1 filet',165,35],['Protéines','Steak','1 steak',250,33],['Protéines','Saumon','1 pavé',280,30],['Protéines','Jambon','2 tranches',70,11],
['Bols','Céréales (sans lait)','1 bol',190,4],['Bols','Corn flakes (sans lait)','1 bol',110,2],['Bols','Muesli (sans lait)','1 bol',230,6],['Bols','Granola (sans lait)','1 bol',230,5],['Bols','Flocons d’avoine (secs)','1 bol',185,6.5],['Bols','Lait entier','1 bol',160,8],['Bols','Lait demi-écrémé','1 bol',120,8],['Bols','Lait écrémé','1 bol',85,8.5],['Bols','Lait d’avoine','1 bol',110,1],['Bols','Lait de soja','1 bol',90,8],['Bols','Yogourt nature','1 bol',150,9],['Bols','Riz cuit','1 bol',260,5],['Bols','Pâtes cuites','1 bol',300,11],['Bols','Salade de fruits','1 bol',120,1],
['Céréales','Corn Flakes · Kellogg’s','1 bol · 30 g',113,2.1],['Céréales','Frosties · Kellogg’s','1 bol · 30 g',112,1.4],['Céréales','Special K · Kellogg’s','1 bol · 30 g',114,2.7],['Céréales','Smacks · Kellogg’s','1 bol · 30 g',113,1.9],['Céréales','Rice Krispies · Kellogg’s','1 bol · 30 g',116,1.8],['Céréales','Crunchy Nut · Kellogg’s','1 bol · 30 g',121,1.8],['Céréales','Trésor · Kellogg’s','1 bol · 40 g',180,3.0],['Céréales','Extra Fruits · Kellogg’s','1 bol · 45 g',184,3.6],['Céréales','All-Bran · Kellogg’s','1 bol · 40 g',134,5.6],['Céréales','Chocapic · Nestlé','1 bol · 30 g',117,2.5],['Céréales','Cini Minis · Nestlé','1 bol · 30 g',123,1.6],['Céréales','Nesquik · Nestlé','1 bol · 30 g',115,2.2],['Céréales','Fitness · Nestlé','1 bol · 30 g',112,2.7],['Céréales','Cheerios · Nestlé','1 bol · 30 g',114,2.4],['Céréales','Lion · Nestlé','1 bol · 30 g',123,1.9],['Céréales','Golden Grahams · Nestlé','1 bol · 30 g',117,1.8],['Céréales','Clusters · Nestlé','1 bol · 40 g',158,3.2],['Céréales','Weetabix','2 biscuits · 38 g',138,4.6],['Céréales','Swiss Müesli · Familia','1 bol · 50 g',180,5.0],['Céréales','C’est bien Crunchy · Familia','1 bol · 50 g',220,4.5],['Céréales','Flocons d’avoine · Kölln','1 bol · 50 g',186,6.8],['Céréales','Oat So Simple · Quaker','1 bol · 40 g',148,4.4],
['Petit-déj','Bol de céréales + lait','1 bol',300,10],['Petit-déj','Flocons d’avoine + lait','1 bol',330,13],['Petit-déj','Tartine beurre-confiture','1 tartine',180,3],['Petit-déj','Croissant','1 croissant',230,4],['Petit-déj','Pain au chocolat','1 pièce',280,5],['Petit-déj','Pain','1 tranche',100,3.5],['Petit-déj','Pancakes','2 pancakes',300,8],
['Snacks','Chocolat','4 carrés',110,1.5],['Snacks','Chips','1 petit sachet',160,2],['Snacks','Biscuits','2 biscuits',100,1],['Snacks','Noix / amandes','1 poignée',180,6],['Snacks','Glace','1 boule',120,2],['Snacks','Muffin','1 muffin',400,6],['Snacks','Gâteau','1 part',350,5],['Snacks','Barre de céréales','1 barre',120,2],
['Boissons','Lait','1 verre',120,8],['Boissons','Jus d’orange','1 verre',110,1.7],['Boissons','Soda','1 canette',140,0],['Boissons','Bière','1 bière (33 cl)',140,1],['Boissons','Vin','1 verre',85,0],['Boissons','Café au lait','1 tasse',60,3],['Boissons','Smoothie','1 bouteille',180,2]
].map(([c,n,u,kc,p],i)=>({id:i,c,n,u,kc,p}));

/* Test de fitness de l'armée (TFA) pour le recrutement — barème OFSPO, édition 2025.
   Chaque tableau va de 25 points (index 0) à 1 point (index 24). */
const TFA=[
 {id:'saut',n:'Saut en longueur sans élan',u:'m',ph:'2,40',t:[2.85,2.80,2.75,2.70,2.65,2.60,2.55,2.50,2.45,2.40,2.35,2.30,2.25,2.20,2.15,2.10,2.05,2.00,1.95,1.90,1.85,1.80,1.75,1.70,1.65],h:'Pieds parallèles, sans élan. Mesuré au point de contact le plus en arrière.'},
 {id:'ballon',n:'Jet du ballon lourd (2 kg, assis)',u:'m',ph:'6,70',t:[8.5,8.3,8.1,7.9,7.7,7.5,7.3,7.1,6.9,6.7,6.5,6.3,6.1,5.9,5.7,5.5,5.3,5.1,4.9,4.7,4.5,4.4,4.3,4.2,4.1],h:'Assis sur un banc, dos au mur, lancer à deux mains par-dessus la tête.'},
 {id:'equi',n:'Équilibre sur une jambe',u:'s',ph:'47',t:[100,88,79,71,64,58,54,51,49,47,45,43,41,39,37,35,33,31,29,26,23,20,17,14,11],h:'Somme gauche + droite (max 60 s par jambe). Yeux fermés après 10 s, tête en arrière après 20 s.'},
 {id:'tronc',n:'Force globale du tronc',u:'s',ph:'130',t:[290,270,250,230,210,190,175,160,145,130,120,110,100,90,80,70,60,50,40,30,25,20,15,10,5],h:'Planche sur les avant-bras, lever un pied après l’autre, un mouvement par seconde.'},
 {id:'course',n:'Course d’endurance progressive',u:'temps',ph:'13:56',t:{piste:['19:42','19:03','18:23','17:42','17:00','16:38','16:16','15:31','14:44','13:56','13:07','12:15','11:22','10:27','9:29','8:29','7:58','7:27','6:21','5:12','4:36','4:00','2:45','1:25','1:00'],navette:['15:30','14:44','13:56','13:31','13:07','12:15','11:48','11:22','10:54','10:27','9:58','9:29','8:59','8:29','7:58','7:27','6:21','5:46','5:12','4:00','3:22','2:45','2:05','1:25','1:00']},h:'Départ à 8,5 km/h, +0,5 km/h tous les 200 m, au rythme d’un signal sonore. Temps tenu jusqu’à l’arrêt.'}];
const TFA_DIST={H:[[80,'Insigne sportif'],[100,'Diplôme'],[110,'Distinction Macolin']],F:[[55,'Insigne sportif'],[75,'Diplôme'],[85,'Distinction Macolin']]};
