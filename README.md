# Korea Rail Studio 0.1 한국어 사용 안내

## 시작하기

1. Windows 10/11 x64에서 KoreaRailStudio.exe를 실행합니다. 디지털 서명이 없는 시험판입니다. 기본 브라우저에 생성기가 열립니다. 프로그램은 사용자 로컬 캐시의 KoreaRailStudio 폴더에 자체 HTML 한 개를 저장합니다. 서버나 설치, API 키는 필요 없습니다. 브라우저 연결이 안 될 경우 함께 제공된 Rail.html을 Edge 또는 Chrome에서 직접 열 수 있습니다.
2. 첫 화면에서 서울 · 경부선 → 수원 · 경부선을 확인합니다. 다른 구간은 우선 경유 노선을 고르고 두 입력란에 역 이름을 입력해 목록에서 선택한 뒤 ‘경로 찾기’를 누릅니다. 예를 들어 서울지하철 2호선에서 강남 → 잠실을 선택할 수 있습니다. 우선 노선은 탐색 비용을 낮춥니다. 다른 선로도 경유할 수 있으므로 결과를 확인하세요.
3. 역 자료가 없으면 ‘노선 양 끝 추정’을 누릅니다. 해당 명칭의 연결된 긴 구간에 가상 A, B역을 둡니다. 지선, 순환선 전체나 공식 기종점을 보장하지 않습니다. 100 m 미만 구간은 지원하지 않습니다.
4. 정차역과 옵션을 조정하고 ‘OpenBVE 노선 ZIP 저장’을 누릅니다. 체크 해제한 중간역의 승강장은 남아 있습니다. 긴 구간은 다운로드 시작까지 시간이 걸립니다.
5. ZIP을 별도 폴더에 모두 풀고 Railway/Route와 Railway/Object를 나란히 유지하세요. OpenBVE에서 Route 아래 KR로 시작하는 CSV를 열고, 보유한 표준궤 차량을 별도로 고르세요. 출발역 정차 위치는 250 m입니다. profile.csv는 위치와 곡률, 구배 추정값을 검토하는 자료로, 출발역이 0 m입니다. radius_m의 0은 직선입니다.

## 데이터와 한계

- Geofabrik 대한민국 261229 OSM 추출본 기반. 선로 구간 15,859개, 역명과 선로 명칭 조합 1,497개, 인근 건물 203,103개를 포함합니다. OSM의 214개 선로 명칭에는 중복, 별칭, 미분류, 시설 연결선이 포함됩니다. 차고지·측선·일부 인입선은 제외했습니다. 국내 모든 영업 노선을 수록한 공식 목록이 아닙니다.
- 선로를 양방향으로 탐색합니다. 방향별 운행 규칙, 분기기, 통과 가능 여부, 폐선 여부를 검증하지 않습니다. 가까운 역과 다른 승강장이 잘못 매칭되거나 누락될 수 있습니다. 25 m마다 선형을 근사하고 최소 곡선 반경 100 m로 제한합니다. 실제와 다르게 휘거나 이음새가 벌어질 수 있습니다.
- 지표 DEM은 약 500 m 해상도입니다. 선택 구배는 약 1 km의 고도 차를 ±25‰로 제한하고 역, 터널, 교량에서 0으로 둡니다. 실제 종단면이 아닙니다. 제한속도는 OSM 숫자 태그 또는 입력한 기본값입니다. 자동 신호와 실제 시각표는 없습니다.
- 지상 건물은 지도상의 중심과 외접 크기, 층수 등을 활용한 단순 모델입니다. 누락된 높이는 추정합니다. 외벽, 역, 터널, 고가, 나무, 병행선, 전차선은 공통 모형입니다. 사진 기반 외관, 실제 선로 수, 특수 궤도 및 모노레일 구조는 재현하지 않습니다. 일부 물체가 겹칠 수 있습니다.
- Linux Chromium에서 생성 및 ZIP 참조를 검사했습니다. Windows 실행과 OpenBVE 주행은 미검증입니다. 실제 철도 운전이나 안전 판단에 사용하지 마세요.

## 출처 및 재빌드

© OpenStreetMap contributors · https://www.openstreetmap.org/copyright · https://download.geofabrik.de/asia/south-korea.html
파생 철도·건물 데이터는 ODbL 1.0 조건으로 제공합니다. https://opendatacommons.org/licenses/odbl/1-0/
network.gz는 gzip JSON 배열이며 좌표와 DEM 고도, 선로 명칭, 선로 구간, 역, 건물, DEM 타일 순입니다. 고도 자료 출처는 TERRAIN.txt, fflate 0.8.2 라이선스는 LICENSE-fflate에 포함합니다. 배포 시 출처와 해당 라이선스를 함께 유지하세요.

소스 폴더에서 Python 3으로 python build.py 실행 후 Windows x64 Go 1.24.4 이상에서 go build -trimpath -ldflags="-s -w -H windowsgui" -o KoreaRailStudio.exe . 실행. Linux 교차 빌드는 GOOS=windows GOARCH=amd64 환경 변수 사용. node check.cjs는 경로 탐색, python test.py는 Playwright와 /usr/bin/chromium을 이용한 ZIP 검사입니다.

내장 DB를 갱신하려면 osmium, scipy, numpy, pillow를 설치한 뒤 python extract.py south-korea.osm.pbf, python scenery.py south-korea.osm.pbf, python terrain.py 순으로 실행하고 terrain.gz를 network.gz로 바꿉니다. 이후 다시 빌드합니다. 지형 다운로드에는 네트워크가 필요합니다.
