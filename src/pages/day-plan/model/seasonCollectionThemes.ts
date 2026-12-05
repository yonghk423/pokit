import { translateUiText } from '@shared/lib/i18n/lib/translateUiText';

export const SEASON_COLLECTION_THEMES = {
  "spring": [
    {
      "themeId": "season-spring-01-light-footsteps",
      "design": "season-spring-01",
      get title() { return translateUiText("가벼운 발걸음"); },
      get concept() { return translateUiText("가벼운 발걸음"); }
    },
    {
      "themeId": "season-spring-02-first-jog",
      "design": "season-spring-02",
      get title() { return translateUiText("다시 시작한 러닝"); },
      get concept() { return translateUiText("다시 시작한 러닝"); }
    },
    {
      "themeId": "season-spring-03-riverside-bicycle",
      "design": "season-spring-03",
      get title() { return translateUiText("강변 자전거"); },
      get concept() { return translateUiText("강변 자전거"); }
    },
    {
      "themeId": "season-spring-04-roller-skating",
      "design": "season-spring-04",
      get title() { return translateUiText("처음 타는 롤러스케이트"); },
      get concept() { return translateUiText("처음 타는 롤러스케이트"); }
    },
    {
      "themeId": "season-spring-05-meadow-picnic",
      "design": "season-spring-05",
      get title() { return translateUiText("봄 소풍"); },
      get concept() { return translateUiText("봄 소풍"); }
    }
  ],
  "summer": [
    {
      "themeId": "season-summer-01-shoreline-walk",
      "design": "season-summer-01",
      get title() { return translateUiText("파도와 발자국"); },
      get concept() { return translateUiText("파도와 발자국"); }
    },
    {
      "themeId": "season-summer-02-surfboard-morning",
      "design": "season-summer-02",
      get title() { return translateUiText("서핑하러 가는 길"); },
      get concept() { return translateUiText("서핑하러 가는 길"); }
    },
    {
      "themeId": "season-summer-03-parasol-reading",
      "design": "season-summer-03",
      get title() { return translateUiText("파라솔 아래"); },
      get concept() { return translateUiText("파라솔 아래"); }
    },
    {
      "themeId": "season-summer-04-pier-fishing",
      "design": "season-summer-04",
      get title() { return translateUiText("여름 낚시"); },
      get concept() { return translateUiText("여름 낚시"); }
    },
    {
      "themeId": "season-summer-05-pool-float",
      "design": "season-summer-05",
      get title() { return translateUiText("물 위의 휴식"); },
      get concept() { return translateUiText("물 위의 휴식"); }
    }
  ],
  "autumn": [
    {
      "themeId": "season-autumn-01-dog-leaf-walk",
      "design": "season-autumn-01",
      get title() { return translateUiText("낙엽 산책"); },
      get concept() { return translateUiText("낙엽 산책"); }
    },
    {
      "themeId": "season-autumn-02-chestnut-basket",
      "design": "season-autumn-02",
      get title() { return translateUiText("밤을 줍는 시간"); },
      get concept() { return translateUiText("밤을 줍는 시간"); }
    },
    {
      "themeId": "season-autumn-03-windy-bus-stop",
      "design": "season-autumn-03",
      get title() { return translateUiText("가을 정류장"); },
      get concept() { return translateUiText("가을 정류장"); }
    },
    {
      "themeId": "season-autumn-04-open-air-painting",
      "design": "season-autumn-04",
      get title() { return translateUiText("가을을 그리다"); },
      get concept() { return translateUiText("가을을 그리다"); }
    },
    {
      "themeId": "season-autumn-05-bench-book",
      "design": "season-autumn-05",
      get title() { return translateUiText("벤치의 한 페이지"); },
      get concept() { return translateUiText("벤치의 한 페이지"); }
    }
  ]
} as const;
