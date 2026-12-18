// 학생이 고를 수 있는 지역 목록 (대표 공항 ICAO 코드에 매핑)
// climate: 비행 전 브리핑 화면에서 보여주는 그 지역의 일반적인 기후 특징 (과학/사회 교과 연계)
export const REGIONS = [
  {
    id: 'jeju',
    name: '제주도',
    emoji: '🌴',
    icao: 'RKPC',
    climate: { tag: '🌊 따뜻한 섬 날씨', text: '제주도는 바다로 둘러싸인 섬이에요. 따뜻하고 비바람이 많이 불어요.' },
  },
  {
    id: 'seoul',
    name: '서울',
    emoji: '🏙️',
    icao: 'RKSI',
    climate: { tag: '🍂 사계절이 뚜렷함', text: '서울은 봄, 여름, 가을, 겨울이 또렷해요. 여름엔 덥고 겨울엔 추워요.' },
  },
  {
    id: 'tokyo',
    name: '도쿄',
    emoji: '🗼',
    icao: 'RJTT',
    climate: { tag: '💧 덥고 습한 여름', text: '도쿄는 여름에 덥고 습해요. 가끔 태풍도 찾아와요.' },
  },
  {
    id: 'osaka',
    name: '오사카',
    emoji: '🏯',
    icao: 'RJBB',
    climate: { tag: '🍂 사계절이 뚜렷함', text: '오사카도 사계절이 있어요. 여름엔 비가 많이 내려요.' },
  },
  {
    id: 'hawaii',
    name: '하와이',
    emoji: '🏝️',
    icao: 'PHNL',
    climate: { tag: '🌴 따뜻한 섬 날씨', text: '하와이는 일년 내내 따뜻해요. 시원한 바닷바람이 불어요.' },
  },
  {
    id: 'guam',
    name: '괌',
    emoji: '🌊',
    icao: 'PGUM',
    climate: { tag: '☀️ 더운 열대 기후', text: '괌은 일년 내내 더워요. 스콜이라는 소나기가 자주 내려요.' },
  },
  {
    id: 'newyork',
    name: '뉴욕',
    emoji: '🗽',
    icao: 'KJFK',
    climate: { tag: '❄️ 추운 겨울', text: '뉴욕은 겨울에 눈이 많이 와요. 여름엔 덥고 습해요.' },
  },
  {
    id: 'paris',
    name: '파리',
    emoji: '🗼',
    icao: 'LFPG',
    climate: { tag: '🌦️ 선선하고 흐림', text: '파리는 일년 내내 선선해요. 비가 조금씩 자주 내려요.' },
  },
];
