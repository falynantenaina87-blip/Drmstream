import { GroupedWork, GroupedEpisode, MergedLecteur } from '../types';

const SAMPLE_HLS_STREAM = 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8';
const SAMPLE_MP4_STREAM = 'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4';
const SAMPLE_MP4_ALT = 'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.webm';
const SAMPLE_EMBED_STREAM = 'https://supervideo.tv/e/sample-demo';

function makeLecteurs(
  filmId: string,
  prefix: string,
  epIndex: number
): MergedLecteur[] {
  const mp4Url = epIndex % 2 === 0 ? SAMPLE_MP4_ALT : SAMPLE_MP4_STREAM;
  return [
    {
      id: `${prefix}-lec-1`,
      film_id: filmId,
      nom_serveur: 'Serveur 1 · MyTV',
      fournisseur: 'MyTV',
      url_iframe: SAMPLE_HLS_STREAM,
      langue: 'VF',
      statut: 'actif',
      qualite: '1080p FHD'
    },
    {
      id: `${prefix}-lec-2`,
      film_id: filmId,
      nom_serveur: 'Serveur 2 · MOON',
      fournisseur: 'MOON',
      url_iframe: mp4Url,
      langue: 'VF',
      statut: 'actif',
      qualite: '720p HD'
    },
    {
      id: `${prefix}-lec-3`,
      film_id: filmId,
      nom_serveur: 'Serveur 3 · VOE',
      fournisseur: 'VOE',
      url_iframe: SAMPLE_HLS_STREAM,
      langue: 'VOSTFR',
      statut: 'actif',
      qualite: '1080p FHD'
    },
    {
      id: `${prefix}-lec-4`,
      film_id: filmId,
      nom_serveur: 'Serveur 4 · FHD1',
      fournisseur: 'FHD1',
      url_iframe: mp4Url,
      langue: 'VOSTFR',
      statut: 'actif',
      qualite: '480p SD'
    },
    {
      id: `${prefix}-lec-5`,
      film_id: filmId,
      nom_serveur: 'Serveur 5 · Stape',
      fournisseur: 'Stape',
      url_iframe: SAMPLE_EMBED_STREAM,
      langue: 'VOSTFR',
      statut: 'mort',
      qualite: '360p'
    }
  ];
}

function generateEpisodes(
  titreSerie: string,
  workId: string,
  saison: number,
  count: number,
  episodeTitles: string[],
  duration = '58 min'
): GroupedEpisode[] {
  const eps: GroupedEpisode[] = [];
  for (let i = 1; i <= count; i++) {
    const sStr = String(saison).padStart(2, '0');
    const eStr = String(i).padStart(2, '0');
    const code = `S${sStr}E${eStr}`;
    const filmId = `${workId}-s${saison}-e${i}`;
    const title = episodeTitles[i - 1] || `Épisode ${i}`;

    eps.push({
      key: `${titreSerie}::s${saison}e${i}`,
      titre_serie: titreSerie,
      saison,
      episode: i,
      code_episode: code,
      cle_tri: `2_drama|${titreSerie.toLowerCase()}|${sStr}|${String(i).padStart(4, '0')}|0000`,
      episode_title: `${titreSerie} — ${code}`,
      synopsis: `${title} — Des révélations inattendues bouleversent le destin des personnages dans cet épisode de la saison ${saison}.`,
      duration,
      languages: ['VF', 'VOSTFR'],
      lecteurs: makeLecteurs(filmId, `${workId}-s${saison}-e${i}`, i),
      sourceFilmIds: [filmId],
      lecteursLoaded: true
    });
  }
  return eps;
}

export const MOCK_CATALOG_WORKS: GroupedWork[] = [
  {
    id: 'alchemy-of-souls',
    titre_serie: 'Alchemy of Souls',
    original_title: 'Hwanhon',
    type: 'drama',
    poster_url: 'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?w=600&auto=format&fit=crop&q=80',
    backdrop_url: 'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?w=1280&auto=format&fit=crop&q=80',
    synopsis: "Dans le pays imaginaire de Daeho, une redoutable sorcière piégée dans le corps d'une jeune femme aveugle croise la route d'un héritier issu d'une grande famille qui sollicite son aide pour changer son destin.",
    release_year: 2022,
    has_explicit_year: true,
    rating: 8.8,
    genres: ['Romance', 'Fantasy', 'Action', 'Drame'],
    duration: '75 min',
    tmdb_id: 135157,
    seasons: [1, 2],
    episodesCached: true,
    availableLanguages: ['VF', 'VOSTFR'],
    isPopular: true,
    popularRank: 1,
    episodes: [
      ...generateEpisodes(
        'Alchemy of Souls',
        'aos',
        1,
        10,
        [
          'L’âme piégée',
          'Le pacte de Daeho',
          'Le maître et la servante',
          'L’épée scellée',
          'La pierre de glace',
          'Les secrets de Songrim',
          'Le piège de l’alchimiste',
          'L’ombre du passé',
          'L’épreuve des mages',
          'Le serment sous la lune'
        ],
        '75 min'
      ),
      ...generateEpisodes(
        'Alchemy of Souls',
        'aos',
        2,
        10,
        [
          'Lumière et ombre',
          'Trois ans plus tard',
          'La mariée de Jinyowon',
          'Souvenirs enfouis',
          'La flamme bleue',
          'Le retour de Naksu',
          'Le cœur de jade',
          'La lune rouge',
          'L’ultime rituel',
          'Une nouvelle aube'
        ],
        '75 min'
      )
    ]
  },
  {
    id: 'alice-in-borderland',
    titre_serie: 'Alice in Borderland',
    original_title: 'Imawa no Kuni no Arisu',
    type: 'drama',
    poster_url: 'https://images.unsplash.com/photo-1509198397868-475647b2a1e5?w=600&auto=format&fit=crop&q=80',
    backdrop_url: 'https://images.unsplash.com/photo-1509198397868-475647b2a1e5?w=1280&auto=format&fit=crop&q=80',
    synopsis: "Un jeune homme passionné de jeux vidéo et ses deux amis se retrouvent soudainement dans un Tokyo déserté où ils doivent participer à des jeux mortels pour survivre.",
    release_year: 2020,
    has_explicit_year: true,
    rating: 8.6,
    genres: ['Thriller', 'Sci-Fi', 'Action', 'Drame'],
    duration: '50 min',
    tmdb_id: 110316,
    seasons: [1, 2],
    episodesCached: true,
    availableLanguages: ['VF', 'VOSTFR'],
    isPopular: true,
    popularRank: 2,
    episodes: [
      ...generateEpisodes(
        'Alice in Borderland',
        'aib',
        1,
        8,
        [
          'Trois de trèfle',
          'Cinq de pique',
          'Sept de cœur',
          'Quatre de trèfle',
          'La Plage',
          'Chasse aux sorcières',
          'Dix de cœur',
          'Fin de partie'
        ],
        '50 min'
      ),
      ...generateEpisodes(
        'Alice in Borderland',
        'aib',
        2,
        8,
        [
          'Le Roi de pique',
          'Le Roi de trèfle',
          'Le Valet de cœur',
          'La Dame de pique',
          'Le Roi de carreau',
          'La Reine de cœur',
          'Le dernier choix',
          'Retour à Shibuya'
        ],
        '54 min'
      )
    ]
  },
  {
    id: 'all-of-us-are-dead',
    titre_serie: 'All of Us Are Dead',
    original_title: 'Jigeum Uri Hakgyoneun',
    type: 'drama',
    poster_url: 'https://images.unsplash.com/photo-1563089145-599997674d42?w=600&auto=format&fit=crop&q=80',
    backdrop_url: 'https://images.unsplash.com/photo-1563089145-599997674d42?w=1280&auto=format&fit=crop&q=80',
    synopsis: "Un lycée devient l'épicentre d'une épidémie de virus zombie. Pris au piège, les élèves doivent s'unir et lutter pour survivre en attendant les secours.",
    release_year: 2022,
    has_explicit_year: true,
    rating: 8.3,
    genres: ['Action', 'Drame', 'Horreur', 'Thriller'],
    duration: '60 min',
    tmdb_id: 99966,
    seasons: [1],
    episodesCached: true,
    availableLanguages: ['VF', 'VOSTFR'],
    isPopular: true,
    popularRank: 3,
    episodes: generateEpisodes(
      'All of Us Are Dead',
      'aouad',
      1,
      12,
      [
        'Le premier patient',
        'Propagation',
        'La salle de diffusion',
        'À la recherche d’un téléphone',
        'La bibliothèque',
        'Le toit verrouillé',
        'Pluie nocturne',
        'Le feu de détresse',
        'Quarantaine',
        'Le gymnase',
        'Évasion de Hyosan',
        'La promesse'
      ],
      '60 min'
    )
  },
  {
    id: 'crash-landing-on-you',
    titre_serie: 'Crash Landing on You',
    original_title: 'Sarangui Bulsichak',
    type: 'drama',
    poster_url: 'https://images.unsplash.com/photo-1534447677768-be436bb09401?w=600&auto=format&fit=crop&q=80',
    backdrop_url: 'https://images.unsplash.com/photo-1534447677768-be436bb09401?w=1280&auto=format&fit=crop&q=80',
    synopsis: "Après un accident de parapente provoqué par une tornade, une riche héritière sud-coréenne atterrit en Corée du Nord et tombe sur un officier de l'armée qui décide de la cacher.",
    release_year: 2019,
    has_explicit_year: true,
    rating: 9.0,
    genres: ['Romance', 'Comédie', 'Drame'],
    duration: '75 min',
    tmdb_id: 94796,
    seasons: [1],
    episodesCached: true,
    availableLanguages: ['VF', 'VOSTFR'],
    isPopular: true,
    popularRank: 4,
    episodes: generateEpisodes(
      'Crash Landing on You',
      'cloy',
      1,
      16,
      [
        'Un atterrissage imprévu',
        'Le village militaire',
        'Identité secrète',
        'La bougie parfumée',
        'Le train pour Pyongyang',
        'Les premières neiges',
        'L’ombre de Séoul',
        'Le piano près du lac',
        'Retour impossible',
        'Le passage de la frontière',
        'Un garde du corps à Séoul',
        'L’anniversaire',
        'Promesse éternelle',
        'L’échange',
        'Au cœur de la zone démilitarisée',
        'En Suisse'
      ],
      '75 min'
    )
  },
  {
    id: 'descendants-of-the-sun',
    titre_serie: 'Descendants of the Sun',
    original_title: 'Taeyangui Huye',
    type: 'drama',
    poster_url: 'https://images.unsplash.com/photo-1579783900882-c0d3dad7b119?w=600&auto=format&fit=crop&q=80',
    backdrop_url: 'https://images.unsplash.com/photo-1579783900882-c0d3dad7b119?w=1280&auto=format&fit=crop&q=80',
    synopsis: "Une histoire d'amour passionnée entre un capitaine des forces spéciales et une chirurgienne dévouée, réunis au cœur d'une zone de crise à l'étranger.",
    release_year: 2016,
    has_explicit_year: true,
    rating: 8.5,
    genres: ['Romance', 'Action', 'Drame'],
    duration: '60 min',
    tmdb_id: 65143,
    seasons: [1],
    episodesCached: true,
    availableLanguages: ['VF', 'VOSTFR'],
    isPopular: true,
    popularRank: 5,
    episodes: generateEpisodes(
      'Descendants of the Sun',
      'dots',
      1,
      12,
      [
        'Première rencontre',
        'Départ pour Urk',
        'Sous le soleil d’Urk',
        'Le dilemme du médecin',
        'Le séisme',
        'Sauvetage dans les décombres',
        'Le choix difficile',
        'Déclaration sous les étoiles',
        'La menace cachée',
        'Mission de secours',
        'Le retour au pays',
        'Sous les aurores'
      ],
      '60 min'
    )
  },
  {
    id: 'goblin',
    titre_serie: 'Goblin: The Lonely and Great God',
    original_title: 'Dokkaebi',
    type: 'drama',
    poster_url: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=600&auto=format&fit=crop&q=80',
    backdrop_url: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=1280&auto=format&fit=crop&q=80',
    synopsis: "Un général immortel condamné à errer sur Terre depuis neuf siècles cherche son épouse humaine, la seule capable de retirer l'épée invisible qui lui permettra enfin de trouver le repos.",
    release_year: 2016,
    has_explicit_year: true,
    rating: 9.1,
    genres: ['Fantasy', 'Romance', 'Drame'],
    duration: '70 min',
    tmdb_id: 67915,
    seasons: [1],
    episodesCached: true,
    availableLanguages: ['VF', 'VOSTFR'],
    isPopular: true,
    popularRank: 6,
    episodes: generateEpisodes(
      'Goblin: The Lonely and Great God',
      'goblin',
      1,
      12,
      [
        'Le Gobelin et la Faucheuse',
        'La fiancée du Gobelin',
        'Porte vers le Québec',
        'Les fleurs de sarrasin',
        'Une vie sous le même toit',
        'La promesse de l’hiver',
        'L’épée invisible',
        'Le destin de Sunny',
        'Neuf cents ans de souvenirs',
        'La vérité révélée',
        'Pluie et adieux',
        'Les quatre vies'
      ],
      '70 min'
    )
  },
  {
    id: 'itaewon-class',
    titre_serie: 'Itaewon Class',
    original_title: 'Itaewon Keullasseu',
    type: 'drama',
    poster_url: 'https://images.unsplash.com/photo-1461896836934-ffe607ba8211?w=600&auto=format&fit=crop&q=80',
    backdrop_url: 'https://images.unsplash.com/photo-1461896836934-ffe607ba8211?w=1280&auto=format&fit=crop&q=80',
    synopsis: "Dans un quartier animé de Séoul, un ancien détenu et ses amis ouvrent un bar-restaurant modeste bien décidés à bâtir un empire et à défier le géant de la restauration qui a détruit sa famille.",
    release_year: 2020,
    has_explicit_year: true,
    rating: 8.6,
    genres: ['Drame', 'Entreprise', 'Romance'],
    duration: '65 min',
    tmdb_id: 96162,
    seasons: [1],
    episodesCached: true,
    availableLanguages: ['VF', 'VOSTFR'],
    isPopular: true,
    popularRank: 7,
    episodes: generateEpisodes(
      'Itaewon Class',
      'itaewon',
      1,
      12,
      [
        'Le premier jour au lycée',
        'La rue d’Itaewon',
        'DanBam ouvre ses portes',
        'La gérante de génie',
        'La concurrence s’éveille',
        'L’immeuble',
        'Le plan à dix ans',
        'L’alliance inattendue',
        'L’actionnaire majoritaire',
        'La chute de Jangga',
        'Nouveau départ',
        'Une nuit douce-amère'
      ],
      '65 min'
    )
  },
  {
    id: 'my-demon',
    titre_serie: 'My Demon',
    original_title: 'Mai Demon',
    type: 'drama',
    poster_url: 'https://images.unsplash.com/photo-1579783902614-a3fb3927b675?w=600&auto=format&fit=crop&q=80',
    backdrop_url: 'https://images.unsplash.com/photo-1579783902614-a3fb3927b675?w=1280&auto=format&fit=crop&q=80',
    synopsis: "Un démon séduisant et cynique perd soudainement ses pouvoirs lorsqu'il croise une héritière glaciale d'un grand conglomérat. Pour survivre, il doit sceller un mariage arrangé avec elle.",
    release_year: 2023,
    has_explicit_year: true,
    rating: 8.2,
    genres: ['Romance', 'Comédie', 'Fantasy'],
    duration: '65 min',
    tmdb_id: 215862,
    seasons: [1],
    episodesCached: true,
    availableLanguages: ['VF', 'VOSTFR'],
    isNew: true,
    episodes: generateEpisodes(
      'My Demon',
      'mydemon',
      1,
      10,
      [
        'Vivre dans la brume',
        'Tout le monde a ses démons',
        'Le contrat',
        'Doux mais dangereux',
        'Juste toi',
        'Roue de la fortune',
        'Relations troubles',
        'Le choix fatidique',
        'La vérité dévoilée',
        'Notre propre paradis'
      ],
      '65 min'
    )
  },
  {
    id: 'queen-of-tears',
    titre_serie: 'Queen of Tears',
    original_title: 'Nunmul-ui Yeowang',
    type: 'drama',
    poster_url: 'https://images.unsplash.com/photo-1578632767115-351597cf2477?w=600&auto=format&fit=crop&q=80',
    backdrop_url: 'https://images.unsplash.com/photo-1578632767115-351597cf2477?w=1280&auto=format&fit=crop&q=80',
    synopsis: "La reine des grands magasins Queens et le prince des supermarchés traversent une crise conjugale après trois ans de mariage, jusqu'à ce qu'une épreuve inattendue ravive leurs sentiments.",
    release_year: 2024,
    has_explicit_year: true,
    rating: 9.0,
    genres: ['Romance', 'Drame', 'Comédie'],
    duration: '80 min',
    tmdb_id: 215720,
    seasons: [1],
    episodesCached: true,
    availableLanguages: ['VF', 'VOSTFR'],
    isPopular: true,
    isNew: true,
    popularRank: 8,
    episodes: generateEpisodes(
      'Queen of Tears',
      'qot',
      1,
      12,
      [
        'Trois ans de mariage',
        'Une nouvelle vie',
        'L’ombre du passé',
        'Le voyage en Allemagne',
        'La chapelle de Sanssouci',
        'Le secret révélé',
        'Le coup d’État',
        'Retour à Yongdu-ri',
        'La pluie sur Séoul',
        'Le journal intime',
        'Seconde chance',
        'Les champs de lavande'
      ],
      '80 min'
    )
  },
  {
    id: 'squid-game',
    titre_serie: 'Squid Game',
    original_title: 'Ojingeo Geim',
    type: 'drama',
    poster_url: 'https://images.unsplash.com/photo-1607604276583-eef5d076aa5f?w=600&auto=format&fit=crop&q=80',
    backdrop_url: 'https://images.unsplash.com/photo-1607604276583-eef5d076aa5f?w=1280&auto=format&fit=crop&q=80',
    synopsis: "Des centaines de joueurs à court d'argent acceptent une invitation étrange à s'affronter dans des jeux pour enfants. À la clé, une somme colossale, mais le prix de l'échec est mortel.",
    release_year: 2021,
    has_explicit_year: true,
    rating: 8.7,
    genres: ['Action', 'Mystère', 'Drame', 'Thriller'],
    duration: '55 min',
    tmdb_id: 93405,
    seasons: [1, 2],
    episodesCached: true,
    availableLanguages: ['VF', 'VOSTFR'],
    isPopular: true,
    isNew: true,
    popularRank: 9,
    episodes: [
      ...generateEpisodes(
        'Squid Game',
        'squid',
        1,
        9,
        [
          'Un, deux, trois, soleil',
          'Enfer',
          'L’homme au parapluie',
          'L’union fait la force',
          'Un monde juste',
          'Gganbu',
          'Les VIP',
          'Leader',
          'Un jour de chance'
        ],
        '55 min'
      ),
      ...generateEpisodes(
        'Squid Game',
        'squid',
        2,
        7,
        [
          'Pain et loterie',
          'Soirée d’Halloween',
          '001',
          'Six jambes',
          'Encore une partie',
          'O X',
          'Ami ou ennemi'
        ],
        '60 min'
      )
    ]
  },
  {
    id: 'the-glory',
    titre_serie: 'The Glory',
    original_title: 'Deo Geullori',
    type: 'drama',
    poster_url: 'https://images.unsplash.com/photo-1534447677768-be436bb09401?w=600&auto=format&fit=crop&q=80',
    backdrop_url: 'https://images.unsplash.com/photo-1534447677768-be436bb09401?w=1280&auto=format&fit=crop&q=80',
    synopsis: "Des années après avoir survécu aux terribles persécutions de ses camarades au lycée, une femme met en œuvre un plan de vengeance méticuleusement orchestré pour leur faire payer leurs crimes.",
    release_year: 2022,
    has_explicit_year: true,
    rating: 8.9,
    genres: ['Drame', 'Thriller', 'Mystère'],
    duration: '52 min',
    tmdb_id: 136283,
    seasons: [1],
    episodesCached: true,
    availableLanguages: ['VF', 'VOSTFR'],
    isNew: true,
    episodes: generateEpisodes(
      'The Glory',
      'glory',
      1,
      10,
      [
        'Le début de la partie',
        'Les pièces sur l’échiquier',
        'L’ombre de Semyeong',
        'La nouvelle institutrice',
        'La disparition',
        'La serre verte',
        'Le secret de l’hôpital',
        'Fissures dans le groupe',
        'L’addition finale',
        'L’hiver s’achève'
      ],
      '52 min'
    )
  },
  {
    id: 'vincenzo',
    titre_serie: 'Vincenzo',
    original_title: 'Binsenjo',
    type: 'drama',
    poster_url: 'https://images.unsplash.com/photo-1579783900882-c0d3dad7b119?w=600&auto=format&fit=crop&q=80',
    backdrop_url: 'https://images.unsplash.com/photo-1579783900882-c0d3dad7b119?w=1280&auto=format&fit=crop&q=80',
    synopsis: "Lors d'un voyage en Corée du Sud, un avocat et consigliere de la mafia italo-coréenne déclare une guerre sans merci à un conglomérat intouchable avec l'aide des locataires d'un immeuble.",
    release_year: 2021,
    has_explicit_year: true,
    rating: 8.8,
    genres: ['Comédie', 'Crime', 'Drame', 'Action'],
    duration: '80 min',
    tmdb_id: 117376,
    seasons: [1],
    episodesCached: true,
    availableLanguages: ['VF', 'VOSTFR'],
    isNew: true,
    episodes: generateEpisodes(
      'Vincenzo',
      'vincenzo',
      1,
      12,
      [
        'Geumga Plaza',
        'La chambre secrète',
        'Le groupe Babel',
        'L’avocate Hong',
        'Le premier procès',
        'Les loups et les moutons',
        'Le vrai visage de Babel',
        'L’oiseau nommé Inzaghi',
        'La revanche du consigliere',
        'La guillotine',
        'L’or de Geumga',
        'La justice du mal'
      ],
      '80 min'
    )
  }
];
