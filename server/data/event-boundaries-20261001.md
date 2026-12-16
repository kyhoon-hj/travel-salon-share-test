# 행사 행정구역 경계

이 자료는 통계청 통계지리정보서비스(SGIS)가 공공누리 제1유형으로 개방한 행정동 경계를 vuski/admdongkor가 가공한 2026-10-01 자료를 사용합니다. 여행샬롱은 좌표를 소수점 6자리로 반올림하고 서버 조회용 바이너리로 변환했으며, 일반구가 있는 시는 시 단위로 묶습니다. CC BY 4.0을 적용합니다.

- [통계지리정보서비스 SGIS](https://sgis.kostat.go.kr)
- [공공누리 제1유형](https://www.kogl.or.kr/info/licenseType1.do)
- [admdongkor 원본 스냅샷](https://github.com/vuski/admdongkor/blob/3bc00489b76696db864bdbea4b19985cdfa8b403/ver20261001/HangJeongDong_ver20261001.geojson)
- [가공 자료 이용 조건](https://github.com/vuski/admdongkor/blob/master/LICENSE-DATA)
- [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)

`python scripts/pack-event-boundaries.py <snapshot.geojson> server/data/event-boundaries-20261001.bin.gz`
