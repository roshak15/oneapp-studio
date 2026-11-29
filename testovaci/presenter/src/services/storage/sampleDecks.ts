import { LectureDeck } from '../../core/types/presentation';

export const SAMPLE_DECKS: Record<string, LectureDeck> = {
  os_processes: {
    title: "Správa procesů a Volání fork() v Linuxu",
    subject: 'Operační systémy a počítačové sítě',
    author: 'Mgr. Filip Hanel',
    template: 'op2',
    op2_color_scheme: 'white',
    slides: [
      {
        "id": "slide-1",
        "title": "Úvod do konceptu procesů",
        "type": "theory",
        "content": {
          "bullet_points": [
            "Proces je běžící instance programu v operačním systému.",
            "Každému procesu OS přiděluje unikátní identifikátor <code>PID</code> (Process ID).",
            "Procesy tvoří strom podle vztahu Rodič (PPID) -> Potomek (PID).",
            "Otázka: Spustíš <code>nano</code> ve dvou terminálech. Kolik procesů a kolik souborů na disku?"
          ]
        },
        "teacher_notes": "Čas: 4 min | Otázka pro třídu: Spustíš nano ve dvou terminálech – kolik procesů a kolik binárek na disku? | Častá chyba: Studenti ztotožňují program (soubor na disku) s procesem. | Vzorová odpověď: Dva procesy s různým PID, jeden binární soubor /usr/bin/nano."
      },
      {
        "id": "slide-2",
        "title": "System Call fork() v C/C++",
        "type": "code_walkthrough",
        "content": {
          "bullet_points": [
            "Volání <code>fork()</code> vytvoří kopii adresního prostoru rodiče (Copy-On-Write).",
            "V rodiči vrací PID potomka, v potomkovi 0, při chybě -1.",
            "Rodič musí potomka vyzvednout přes <code>waitpid()</code>, jinak vznikne zombie.",
            "Predikce: Co by se stalo, kdyby rodič volání waitpid() vynechal?"
          ],
          "code": {
            "language": "cpp",
            "highlight_lines": "8,10-13,17",
            "snippet": "#include <stdio.h>\n#include <stdlib.h>\n#include <unistd.h>\n#include <sys/wait.h>\n\nint main(void) {\n    printf(\"Hlavní proces PID: %d\\n\", getpid());\n    pid_t pid = fork();\n\n    if (pid < 0) {\n        perror(\"fork\");\n        return EXIT_FAILURE;\n    } else if (pid == 0) {\n        printf(\"[POTOMEK] PID: %d, PPID: %d\\n\", getpid(), getppid());\n        return EXIT_SUCCESS;\n    }\n    waitpid(pid, NULL, 0);\n    printf(\"[RODIČ] Potomek %d skončil.\\n\", pid);\n    return EXIT_SUCCESS;\n}"
          }
        },
        "teacher_notes": "Čas: 8 min | Otázka pro třídu: Proměnná int x = 10; potomek ji po fork() změní na 20. Jakou hodnotu uvidí rodič? | Častá chyba: Studenti si myslí, že rodič a potomek sdílejí proměnné. | Vzorová odpověď: Rodič vidí 10 – díky Copy-On-Write dostane potomek při zápisu vlastní kopii stránky."
      },
      {
        "id": "slide-3",
        "title": "Verifikace rodokmenu v CLI",
        "type": "terminal_output",
        "content": {
          "bullet_points": [
            "Hierarchii zobrazíme přes <code>ps -eo pid,ppid,stat,comm --forest</code> nebo <code>pstree</code>.",
            "Úkol: Najdi ve výpisu zombie proces a urči PID jeho rodiče."
          ],
          "terminal": {
            "command": "ps -eo pid,ppid,stat,comm --forest | grep -A2 my_process",
            "output": "   PID  PPID STAT COMMAND\n  1234  1200 S    my_process\n  1235  1234 Z     \\_ my_process <defunct>\n  1236  1234 S     \\_ my_process"
          }
        },
        "teacher_notes": "Čas: 6 min | Otázka pro třídu: Proces 1235 je ve stavu Z. Pomůže kill -9 1235? | Častá chyba: Studenti se snaží zombie zabít signálem. | Vzorová odpověď: Ne – zombie už skončila; je nutné, aby rodič 1234 zavolal wait(), nebo rodiče ukončit, pak zombie adoptuje a uklidí systemd (PID 1)."
      }
    ]
  },
  ps_sockets: {
    title: "TCP Klient-Server Sokety a Síťové Rozhraní",
    subject: 'Operační systémy a počítačové sítě',
    author: 'Mgr. Filip Hanel',
    template: 'op2',
    op2_color_scheme: 'white',
    slides: [
      {
        "id": "slide-ps-1",
        "title": "Síťová Topologie Školního Labu",
        "type": "network_topology",
        "content": {
          "bullet_points": [
            "Subnet <code>192.168.10.0/24</code> pro počítačovou učebnu PS.",
            "L2 switch přepíná rámce podle MAC, porty TCP neřeší.",
            "Úkol: Kolik použitelných adres hostů nabízí prefix /24?"
          ],
          "mermaid_diagram": "graph TD\n    subgraph Ucebna [Školní učebna PS 192.168.10.0/24]\n        PC1[Student PC-01\\n192.168.10.11] --- SW[L2 Switch Catalyst]\n        PC2[Student PC-02\\n192.168.10.12] --- SW\n        SRV[Server C\\n192.168.10.50:8080/TCP] --- SW\n    end\n    SW ---|VLAN 10| R1[L3 Router Mikrotik\\n192.168.10.1]\n    R1 ---|NAT/WAN| INET((Školní WAN))\n    style SW fill:#1e293b,stroke:#38bdf8,color:#fff\n    style R1 fill:#1e3a8a,stroke:#60a5fa,color:#fff\n    style INET fill:#0284c7,stroke:#bae6fd,color:#fff"
        },
        "teacher_notes": "Čas: 5 min | Otázka pro třídu: Kolik hostů má /24 a jakou výchozí bránu nastavíš na PC-01? | Častá chyba: Studenti přiřazují L2 switchi práci s TCP porty. | Vzorová odpověď: 254 hostů (256 minus adresa sítě a broadcast), brána 192.168.10.1."
      },
      {
        "id": "slide-ps-2",
        "title": "C Soketový Server v POSIXu",
        "type": "code_walkthrough",
        "content": {
          "bullet_points": [
            "Soket vytvoří <code>socket(AF_INET, SOCK_STREAM, 0)</code>.",
            "<code>bind()</code> naváže IP a port, <code>listen()</code> zahájí naslouchání.",
            "Každé volání vrací -1 při chybě – návratovou hodnotu vždy kontroluj.",
            "Predikce: Jaký port uvidíš v ss, když vynecháš <code>htons()</code>?"
          ],
          "code": {
            "language": "c",
            "highlight_lines": "1,6,8,10",
            "snippet": "int server_fd = socket(AF_INET, SOCK_STREAM, 0);\nif (server_fd < 0) { perror(\"socket\"); exit(EXIT_FAILURE); }\nstruct sockaddr_in address;\nmemset(&address, 0, sizeof(address));\naddress.sin_family = AF_INET;\naddress.sin_port = htons(8080);\naddress.sin_addr.s_addr = htonl(INADDR_ANY);\nif (bind(server_fd, (struct sockaddr *)&address, sizeof(address)) < 0) { perror(\"bind\"); exit(EXIT_FAILURE); }\nif (listen(server_fd, 5) < 0) { perror(\"listen\"); exit(EXIT_FAILURE); }\nint client_fd = accept(server_fd, NULL, NULL);"
          }
        },
        "teacher_notes": "Čas: 10 min | Otázka pro třídu: Jaký port se otevře, když napíšeš address.sin_port = 8080 bez htons()? | Častá chyba: Studenti neřeší pořadí bajtů a nekontrolují návratové hodnoty. | Vzorová odpověď: 36895 – na little-endian x86 se bajty 0x1F90 prohodí na 0x901F."
      },
      {
        "id": "slide-ps-3",
        "title": "Diagnostika soketů pomocí ss a netstat",
        "type": "terminal_output",
        "content": {
          "bullet_points": [
            "Přepínače: <code>-t</code> TCP, <code>-u</code> UDP, <code>-l</code> naslouchající, <code>-p</code> proces, <code>-n</code> čísla.",
            "Úkol: Je server z výpisu dostupný z jiného PC v učebně? Zdůvodni."
          ],
          "terminal": {
            "command": "ss -tulpn | grep -E '8080|3000'",
            "output": "tcp   LISTEN   0   5     0.0.0.0:8080     0.0.0.0:*   users:((\"server_c\",pid=4512,fd=3))\ntcp   LISTEN   0   511   127.0.0.1:3000   0.0.0.0:*   users:((\"node\",pid=174,fd=19))"
          }
        },
        "teacher_notes": "Čas: 6 min | Otázka pro třídu: Která ze dvou služeb je dostupná ze sítě a která jen lokálně? | Častá chyba: Studenti přehlížejí rozdíl mezi 0.0.0.0 a 127.0.0.1. | Vzorová odpověď: Port 8080 (0.0.0.0) je dostupný ze sítě, port 3000 (127.0.0.1) jen z tohoto počítače – služby, které nemají být veřejné, se vážou na loopback."
      }
    ]
  },
  www_servers: {
    title: "WWW servery: Apache (httpd), Nginx, Reverse Proxy, Caddy a HTTPS",
    subject: 'Počítačové sítě a serverové služby (4.Op)',
    author: 'Mgr. Filip Hanel',
    template: 'op2',
    op2_color_scheme: 'white',
    durationMinutes: 90,
    slides: [
      {
        "id": "slide-www-0",
        "title": "WWW servery v praxi — zadání a cíle dvouhodinovky",
        "type": "theory",
        "content": {
          "bullet_points": [
            "<strong>Reálný scénář:</strong> Jeden server AlmaLinux s jednou IP adresou musí bezpečně obsloužit statické weby, PHP intranet s <code>.htaccess</code> i Node.js aplikaci na <code>:3000</code> pod HTTPS.",
            "<strong>Cíle (Aplikovat):</strong> Nakonfigurujete <code>httpd</code> (<code>httpd.conf</code>, <code>VirtualHost</code>, <code>.htaccess</code>) i <code>Nginx</code> (<code>server {}</code>, <code>root</code>, <code>proxy_pass</code>) a přepíšete nasazení do <code>Caddyfile</code>.",
            "<strong>Cíle (Analyzovat &amp; Hodnotit):</strong> Odhalíte příčiny chyb <code>403</code>, <code>404</code> a <code>502</code> (včetně SELinuxu) a zdůvodníte volbu mezi Apache, Nginx a Caddy.",
            "<strong>Vstupní rozcvička (1 min):</strong> Které TCP porty používá HTTP/HTTPS a jakou roli hraje před otevřením stránky záznam <code>A</code> v DNS?"
          ]
        },
        "teacher_notes": "Čas: 4 min (celkový blok 90 min s praktickou konfigurací) | Vstupní check: Porty 80/TCP a 443/TCP, DNS A/AAAA překládá doménu na IP adresu serveru."
      },
      {
        "id": "slide-www-1",
        "title": "1. Architektura klient–server a průběh HTTP/HTTPS požadavku",
        "type": "network_topology",
        "content": {
          "bullet_points": [
            "<strong>Asymetrie rolí:</strong> Klient (prohlížeč / CLI) spojení aktivně zahajuje; WWW server pasivně naslouchá na <code>80/TCP</code> (HTTP) nebo <code>443/TCP</code> (HTTPS).",
            "<strong>4 kroky spojení:</strong> 1) DNS překlad domény na IP → 2) TCP 3-way handshake → 3) TLS handshake (u HTTPS) → 4) <code>HTTP Request</code> a <code>HTTP Response</code>.",
            "<strong>Hlavička <code>Host:</code> (HTTP/1.1):</strong> Povinný identifikátor, podle kterého jeden server na jedné IP pozná, který virtuální web má vrátit.",
            "<strong>Otázka:</strong> Proč na jednom portu <code>:80</code> nemůže naslouchat Apache i Nginx současně, ale jediný z nich obslouží 50 různých domén?"
          ],
          "mermaid_diagram": "sequenceDiagram\n    participant K as Klient (Prohlížeč / curl)\n    participant D as DNS Server\n    participant S as WWW Server (:80 / :443)\n    participant B as DocumentRoot / Backend\n    K->>D: 1. DNS dotaz www.skola.local (A / AAAA)\n    D-->>K: IP adresa serveru\n    K->>S: 2. TCP 3-way handshake (+ 3. TLS handshake u :443)\n    K->>S: 4. HTTP/1.1 GET / (Host: www.skola.local)\n    S->>B: Čtení ze složky webu nebo proxy_pass\n    B-->>S: Soubor / JSON odpověď\n    S-->>K: HTTP/1.1 200 OK + obsah stránky"
        },
        "teacher_notes": "Čas: 5 min | Vzorová odpověď: Port 80 na jedné IP adrese může v jádře držet jen jedna služba (socket), ale uvnitř HTTP požadavku si tato služba přečte hlavičku Host: a vybere správný VirtualHost."
      },
      {
        "id": "slide-www-2",
        "title": "2. WWW klienti — prohlížeče, jádra a CLI diagnostika",
        "type": "table",
        "content": {
          "bullet_points": [
            "<strong>Kontext statistik (StatCounter Global, vč. mobilů):</strong> Dominuje jádro <code>Blink</code>; na desktopu v ČR má Safari nižší podíl a Firefox vyšší než globálně.",
            "<strong>Nástroje správce mimo tabulku prohlížečů:</strong> <code>curl -I</code> a <code>wget</code> pro kontrolu HTTP hlaviček a TLS v terminálu, Postman/Insomnia pro REST API.",
            "<strong>Mini-úkol:</strong> Kdy při ladění serveru použijete <code>curl -vI http://domena</code> místo běžného prohlížeče?"
          ],
          "table": {
            "headers": [
              "WWW prohlížeč",
              "Vykreslovací + JS jádro",
              "Podíl (StatCounter Global)",
              "Typické uplatnění v praxi"
            ],
            "rows": [
              [
                "Google Chrome / Chromium",
                "Blink + V8",
                "~65 %",
                "Dominantní multiplatformní prohlížeč, silné DevTools (záložka Network)."
              ],
              [
                "Apple Safari",
                "WebKit + JavaScriptCore",
                "~18 %",
                "Výchozí prohlížeč na iOS, iPadOS a macOS; klíčový mobilní podíl."
              ],
              [
                "Microsoft Edge",
                "Blink + V8",
                "~5 %",
                "Firemní stanice s Windows, integrace s Active Directory / Microsoft 365."
              ],
              [
                "Mozilla Firefox",
                "Gecko + SpiderMonkey",
                "~3 %",
                "Nezávislý open-source prohlížeč, standard na Linuxu, důraz na soukromí."
              ]
            ]
          }
        },
        "teacher_notes": "Čas: 4 min | Odpověď na mini-úkol: Na serveru bez GUI přes SSH, pro okamžité ověření stavového kódu (301/403/502) bez mezipaměti (cache) prohlížeče."
      },
      {
        "id": "slide-www-3",
        "title": "2. WWW servery — uplatnění a interpretace podílů (W3Techs)",
        "type": "table",
        "content": {
          "bullet_points": [
            "<strong>Proč součet přesahuje 100 %:</strong> W3Techs měří obě vrstvy — <strong>Cloudflare</strong> je globální Edge CDN/reverzní proxy před cílovým origin serverem (často Nginx nebo Apache).",
            "<strong>Otázka:</strong> Který server ze seznamu si na AlmaLinux jako běžný origin démon nenainstalujete a proč?"
          ],
          "table": {
            "headers": [
              "WWW server / platforma",
              "Podíl (W3Techs)",
              "Architektura",
              "Kde se nejčastěji uplatňuje"
            ],
            "rows": [
              [
                "Nginx",
                "~34 %",
                "Event-driven (asynchronní)",
                "Vysoká návštěvnost, statika, reverse proxy, load balancer, kontejnery."
              ],
              [
                "Apache HTTP Server (httpd)",
                "~29 %",
                "Modulární (MPM event/prefork)",
                "Sdílený webhosting, PHP/CMS (WordPress), flexibilní .htaccess."
              ],
              [
                "Cloudflare Server",
                "~23 %",
                "Globální Edge / CDN proxy",
                "Ochrana před DDoS, WAF, kešování před koncovým origin serverem."
              ],
              [
                "LiteSpeed / OpenLiteSpeed",
                "~13 %",
                "Event-driven",
                "Rychlý hosting s HTTP/3 (komerční edice plně čte Apache .htaccess, OpenLiteSpeed jen rewrite)."
              ],
              [
                "Microsoft IIS",
                "~5 %",
                "Součást Windows Serveru",
                "Podnikové intranety, ASP.NET / .NET aplikace, autentizace přes AD."
              ],
              [
                "Caddy",
                "< 1 % (rostoucí)",
                "Go (moderní, auto-HTTPS)",
                "Rychlé nasazení moderních aplikací a Dockeru s automatickým TLS."
              ]
            ]
          }
        },
        "teacher_notes": "Čas: 5 min | Odpověď: Cloudflare (cloudová proxy služba) a Microsoft IIS (vázaný na Windows Server)."
      },
      {
        "id": "slide-www-4",
        "title": "3. Apache (httpd) na AlmaLinuxu — instalace, cesty a SELinux",
        "type": "terminal_output",
        "content": {
          "bullet_points": [
            "<strong>RHEL / AlmaLinux jmenování:</strong> balíček i systémová služba se jmenují <code>httpd</code> (na Debianu/Ubuntu <code>apache2</code>).",
            "<strong>Mapa cest:</strong> hlavní <code>/etc/httpd/conf/httpd.conf</code> | virtuální weby <code>/etc/httpd/conf.d/*.conf</code> | výchozí <strong>DocumentRoot</strong> <code>/var/www/html</code> | logy <code>/var/log/httpd/</code>.",
            "<strong>Bezpečný postup:</strong> instalace → kontrola syntaxe <code>httpd -t</code> → spuštění služby → povolení ve <code>firewalld</code> → SELinux kontext <code>httpd_sys_content_t</code>."
          ],
          "terminal": {
            "command": "sudo dnf install -y httpd && sudo httpd -t && sudo systemctl enable --now httpd && sudo firewall-cmd --permanent --add-service={http,https} && sudo firewall-cmd --reload",
            "output": "Syntax OK\nCreated symlink /etc/systemd/system/multi-user.target.wants/httpd.service -> /usr/lib/systemd/system/httpd.service.\nsuccess\nsuccess"
          }
        },
        "teacher_notes": "Čas: 6 min | Častá chyba: Studenti umístí web do /home/uzivatel/web a dostanou 403 Forbidden kvůli chybějícímu právu průchodu (+x) a SELinux kontextu user_home_t."
      },
      {
        "id": "slide-www-5",
        "title": "3. Šablona /etc/httpd/conf/httpd.conf s popisem",
        "type": "code_walkthrough",
        "content": {
          "bullet_points": [
            "Výuková kostra klíčových direktiv (výchozí soubor na AlmaLinuxu má ~350 řádků s komentáři): <code>ServerRoot</code>, <code>Listen</code>, <code>User/Group</code> a <code>DocumentRoot</code>.",
            "Blok <code>&lt;Directory&gt;</code> řídí přístupová práva (<code>Require all granted</code>) a povolení <code>.htaccess</code> (<code>AllowOverride</code>).",
            "<code>IncludeOptional conf.d/*.conf</code> na konci souboru připojí všechny samostatné konfigurace virtuálních webů.",
            "<strong>Otázka:</strong> Proč v produkčním <code>&lt;Directory&gt;</code> uvádíme <code>Options -Indexes</code> místo výchozího <code>Indexes</code>?"
          ],
          "code": {
            "language": "apache",
            "highlight_lines": "2,5,11,14-18,21",
            "snippet": "# Kořen konfigurace a modulů Apache na AlmaLinuxu\nServerRoot \"/etc/httpd\"\n\n# TCP port (lze omezit i na konkrétní rozhraní, např. 192.168.10.5:80)\nListen 80\n\n# Neprivilegovaný účet a skupina pro worker procesy\nUser apache\nGroup apache\n\n# Výchozí kořenová složka webu na disku (DocumentRoot)\nDocumentRoot \"/var/www/html\"\n\n<Directory \"/var/www/html\">\n    Options -Indexes +FollowSymLinks   # Zakáže výpis obsahu složky bez indexu\n    AllowOverride None                 # Ignoruje .htaccess (vyšší výkon a bezpečnost)\n    Require all granted                # Povolí čtení webu klientům\n</Directory>\n\nDirectoryIndex index.html index.php    # Výchozí soubory v adresáři\nIncludeOptional conf.d/*.conf          # Načte všechny VirtualHost soubory"
          }
        },
        "teacher_notes": "Čas: 7 min | Odpověď: Options -Indexes zabrání automatickému vypsání seznamu všech souborů ve složce (Directory Listing), pokud v ní chybí index.html."
      },
      {
        "id": "slide-www-6",
        "title": "3. Soubor .htaccess v Apache — přepis pravidel za běhu",
        "type": "code_walkthrough",
        "content": {
          "bullet_points": [
            "<strong>Účel:</strong> Lokální úprava pravidel přímo ve složce webu <strong>bez restartu služby</strong> <code>httpd</code> (typické pro sdílený webhosting a CMS).",
            "<strong>Nutná podmínka:</strong> V nadřazeném <code>&lt;Directory&gt;</code> musí být <code>AllowOverride All</code> (nebo např. <code>FileInfo</code>). Výchozí <code>None</code> soubor tiše ignoruje!",
            "<strong>Výkonnostní daň:</strong> Apache při každém požadavku prohledává <code>.htaccess</code> ve všech nadřazených složkách → na vlastním serveru pište pravidla do <code>conf.d/*.conf</code>.",
            "<strong>Predikce:</strong> Vložíte níže uvedený <code>.htaccess</code> do <code>/var/www/html</code> na čerstvém AlmaLinuxu. Přesměruje se HTTP na HTTPS?"
          ],
          "code": {
            "language": "apache",
            "highlight_lines": "2,5-7,10-12,15,18",
            "snippet": "# Zákaz výpisu obsahu adresáře\nOptions -Indexes\n\n# 1) Přesměrování z HTTP na HTTPS (vyžaduje mod_rewrite)\nRewriteEngine On\nRewriteCond %{HTTPS} !=on\nRewriteRule ^ https://%{HTTP_HOST}%{REQUEST_URI} [L,R=301]\n\n# 2) Čisté URL pro PHP router (pokud soubor/složka fyzicky neexistuje)\nRewriteCond %{REQUEST_FILENAME} !-f\nRewriteCond %{REQUEST_FILENAME} !-d\nRewriteRule ^ index.php [L]\n\n# 3) Vlastní chybová stránka\nErrorDocument 404 /chyby/404.html\n\n# 4) Omezení přístupu pouze ze školní podsítě\nRequire ip 192.168.10.0/24"
          }
        },
        "teacher_notes": "Čas: 6 min | Odpověď na predikci: Nepřesměruje! Čerstvý AlmaLinux má pro /var/www/html nastaveno AllowOverride None, takže .htaccess zcela ignoruje."
      },
      {
        "id": "slide-www-7",
        "title": "3. VirtualHost a DocumentRoot v Apache (/etc/httpd/conf.d/)",
        "type": "code_walkthrough",
        "content": {
          "bullet_points": [
            "Jeden <code>httpd</code> obslouží desítky domén pomocí bloků <code>&lt;VirtualHost *:80&gt;</code> rozlišených direktivou <code>ServerName</code> (podle HTTP hlavičky <code>Host:</code>).",
            "<strong>Kritické pravidlo na AlmaLinuxu:</strong> Každý nový <code>DocumentRoot</code> mimo <code>/var/www/html</code> <strong>musí mít vlastní blok <code>&lt;Directory&gt;</code></strong> s <code>Require all granted</code>, jinak vrací <code>403 Forbidden</code>!",
            "Po vytvoření složky nezapomeňte na SELinux kontext: <code>sudo restorecon -Rv /var/www</code> a test <code>sudo httpd -t</code>.",
            "<strong>Diagnostika:</strong> Web <code>moodle.skola.local</code> vrací <code>403 Forbidden</code>, i když <code>index.php</code> existuje. Jaké 2 věci zkontrolujete jako první?"
          ],
          "code": {
            "language": "apache",
            "highlight_lines": "2-4,6-9,15-17,19-21",
            "snippet": "# /etc/httpd/conf.d/skola-vhosts.conf\n<VirtualHost *:80>\n    ServerName intranet.skola.local\n    DocumentRoot \"/var/www/intranet\"\n\n    <Directory \"/var/www/intranet\">\n        AllowOverride All\n        Require all granted\n    </Directory>\n\n    ErrorLog  /var/log/httpd/intranet_error.log\n    CustomLog /var/log/httpd/intranet_access.log combined\n</VirtualHost>\n\n<VirtualHost *:80>\n    ServerName moodle.skola.local\n    DocumentRoot \"/var/www/moodle\"\n\n    <Directory \"/var/www/moodle\">\n        AllowOverride None\n        Require all granted\n    </Directory>\n</VirtualHost>"
          }
        },
        "teacher_notes": "Čas: 7 min | Odpověď na diagnostiku: 1) Zda nechybí <Directory \"/var/www/moodle\"> s Require all granted, 2) SELinux kontext (ls -Z /var/www/moodle -> restorecon) a oprávnění čtení pro uživatele apache."
      },
      {
        "id": "slide-www-8",
        "title": "4. Nginx na AlmaLinuxu — architektura a /etc/nginx/nginx.conf",
        "type": "code_walkthrough",
        "content": {
          "bullet_points": [
            "<strong>Event-driven model:</strong> 1 <code>master</code> proces + asynchronní <code>worker</code> procesy zvládnou tisíce spojení s minimální spotřebou RAM.",
            "<strong>Slovníček Apache → Nginx:</strong> <code>&lt;VirtualHost&gt;</code> = <code>server {}</code> | <code>DocumentRoot</code> = <code>root</code> | <code>.htaccess</code> = <strong>nepodporuje se</strong> (vše centrálně v <code>conf.d</code>).",
            "<strong>Past na AlmaLinuxu:</strong> Výchozí <code>/etc/nginx/nginx.conf</code> již obsahuje blok <code>server { listen 80 default_server; root /usr/share/nginx/html; }</code> — dbejte na přesný <code>server_name</code> ve vlastních souborech!"
          ],
          "code": {
            "language": "nginx",
            "highlight_lines": "1,2,9,13,15,16",
            "snippet": "# Zkrácená kostra /etc/nginx/nginx.conf na AlmaLinuxu\nuser nginx;\nworker_processes auto;\nerror_log /var/log/nginx/error.log notice;\n\nevents {\n    worker_connections 1024;\n}\n\nhttp {\n    include       /etc/nginx/mime.types;\n    sendfile      on;\n    include       /etc/nginx/conf.d/*.conf;   # Načtení virtuálních webů\n\n    server {\n        listen       80 default_server;       # Výchozí fallback server!\n        root         /usr/share/nginx/html;\n    }\n}"
          }
        },
        "teacher_notes": "Čas: 6 min | Praktická poznámka: Instalace na AlmaLinuxu: sudo dnf install -y nginx && sudo nginx -t && sudo systemctl enable --now nginx."
      },
      {
        "id": "slide-www-9",
        "title": "4. Nginx — virtuální hostitelé server {} a direktiva root",
        "type": "code_walkthrough",
        "content": {
          "bullet_points": [
            "Každý virtuální web má vlastní soubor v <code>/etc/nginx/conf.d/*.conf</code> s blokem <code>server {}</code>.",
            "<code>root /var/www/web;</code> určuje kořenovou složku webu; každý příkaz v Nginxu <strong>musí končit středníkem <code>;</code></strong>.",
            "<code>try_files $uri $uri/ =404;</code> ověří existenci souboru, pak složky, a jinak bezpečně vrátí chybu <code>404</code>.",
            "<strong>Úkol:</strong> Kterými dvěma příkazy bezpečně ověříte a bez výpadku spojení nasadíte změnu v konfiguraci Nginxu?"
          ],
          "code": {
            "language": "nginx",
            "highlight_lines": "3,4,7,11,16",
            "snippet": "# /etc/nginx/conf.d/web.skola.local.conf\nserver {\n    listen 80;\n    server_name web.skola.local www.web.skola.local;\n\n    # Kořenová složka webu (obdoba DocumentRoot v Apache)\n    root /var/www/web;\n    index index.html index.htm;\n\n    # Bezpečné směrování statických požadavků\n    location / {\n        try_files $uri $uri/ =404;\n    }\n\n    # Samostatné logy pro tento virtuální web\n    access_log /var/log/nginx/web_access.log;\n    error_log  /var/log/nginx/web_error.log;\n}"
          }
        },
        "teacher_notes": "Čas: 6 min | Odpověď: sudo nginx -t && sudo systemctl reload nginx (reload přenačte konfiguraci bez přerušení probíhajících stahování)."
      },
      {
        "id": "slide-www-10",
        "title": "5. Nginx jako Reverse Proxy před aplikačním serverem",
        "type": "code_walkthrough",
        "content": {
          "bullet_points": [
            "Aplikační backend (Node.js na <code>:3000</code>, Python/Gunicorn na <code>:8000</code>) běží jen na <code>127.0.0.1</code> — do sítě vystavíme pouze <strong>Nginx</strong>.",
            "Nginx zajišťuje <strong>TLS terminaci (HTTPS)</strong>, kompresi, statické soubory i rozkládání zátěže (<code>upstream</code>).",
            "Hlavičky <code>X-Real-IP</code> a <code>X-Forwarded-Proto</code> předají aplikaci skutečnou IP klienta a informaci o HTTPS.",
            "<strong>AlmaLinux SELinux past:</strong> Vrací-li Nginx <code>502 Bad Gateway</code>, přestože <code>curl 127.0.0.1:3000</code> funguje, povolte: <code>sudo setsebool -P httpd_can_network_connect 1</code>!"
          ],
          "code": {
            "language": "nginx",
            "highlight_lines": "7,9-12",
            "snippet": "# /etc/nginx/conf.d/app-proxy.conf\nserver {\n    listen 80;\n    server_name app.skola.local;\n\n    location / {\n        proxy_pass http://127.0.0.1:3000;\n        proxy_http_version 1.1;\n        proxy_set_header Host              $host;\n        proxy_set_header X-Real-IP         $remote_addr;\n        proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;\n        proxy_set_header X-Forwarded-Proto $scheme;\n    }\n}"
          }
        },
        "teacher_notes": "Čas: 7 min | Ukázka do výuky: Nechte studenty nasimulovat 502 při vypnutém httpd_can_network_connect a ukázat záznam v /var/log/audit/audit.log nebo /var/log/nginx/error.log."
      },
      {
        "id": "slide-www-11",
        "title": "5. Caddy — minimalistický Caddyfile a automatické HTTPS",
        "type": "code_walkthrough",
        "content": {
          "bullet_points": [
            "<strong>Caddy</strong> (napsaný v Go; na AlmaLinuxu přes COPR/EPEL) kombinuje statický WWW server a reverse proxy s minimem konfigurace v <code>/etc/caddy/Caddyfile</code>.",
            "<strong>Automatické HTTPS:</strong> Pro veřejné domény sám přes protokol <strong>ACME</strong> (Let's Encrypt) získá i obnovuje certifikát a přesměruje <code>:80 → :443</code> (+ HTTP/2 a HTTP/3).",
            "<strong>Veřejná vs. lokální doména:</strong> Pro školní testovací domény <code>*.local</code> přidejte <code>tls internal</code>, protože Let's Encrypt neveřejnou doménu neověří!",
            "<strong>Srovnání:</strong> Co v Nginxu + Certbotu zabere ~25 řádků a cron, zapíšete v Caddyfile na 3 řádky."
          ],
          "code": {
            "language": "caddyfile",
            "highlight_lines": "3-5,8-10,13-16",
            "snippet": "# /etc/caddy/Caddyfile\n# 1) Veřejný statický web (automatický Let's Encrypt TLS certifikát)\nweb.skola.cz {\n    root * /var/www/web\n    file_server\n}\n\n# 2) Veřejná reverse proxy před Node.js aplikací\napp.skola.cz {\n    reverse_proxy 127.0.0.1:3000\n}\n\n# 3) Interní školní doména v laboratoři (vlastní lokální CA)\napp.skola.local {\n    tls internal\n    reverse_proxy 127.0.0.1:3000\n}"
          }
        },
        "teacher_notes": "Čas: 6 min | Poznámka: Pro veřejné ACME ověření musí DNS A/AAAA záznam směřovat na veřejnou IP serveru a porty 80/443 musí být průchozí z internetu."
      },
      {
        "id": "slide-www-12",
        "title": "5. HTTPS (TLS 1.3), certifikáty a diagnostika chyb",
        "type": "code_walkthrough",
        "content": {
          "bullet_points": [
            "<strong>3 pilíře HTTPS (port 443/TCP):</strong> <em>Důvěrnost</em> (šifrování), <em>Integrita</em> (ochrana před změnou dat) a <em>Autentizace</em> (X.509 certifikát od důvěryhodné CA).",
            "<strong>Nasazení v Apache/Nginx:</strong> Automaticky přes <code>sudo certbot --nginx -d web.skola.cz</code> (nebo <code>--apache</code>, 90denní obnova), případně ruční cesty k <code>fullchain.pem</code> a <code>privkey.pem</code>.",
            "<strong>Rychlá diagnostika:</strong> <code>403</code> = chybí <code>&lt;Directory&gt;</code> / práva <code>+x</code> / SELinux souboru | <code>404</code> = špatný <code>DocumentRoot</code>/<code>root</code> | <code>502</code> = neběží backend nebo SELinux <code>httpd_can_network_connect</code>."
          ],
          "code": {
            "language": "nginx",
            "highlight_lines": "2,5,6,7",
            "snippet": "# Ukázka TLS bloku v Nginxu (typicky vygeneruje Certbot)\nserver {\n    listen 443 ssl;\n    http2 on;\n    server_name web.skola.cz;\n\n    ssl_certificate     /etc/letsencrypt/live/web.skola.cz/fullchain.pem;\n    ssl_certificate_key /etc/letsencrypt/live/web.skola.cz/privkey.pem;\n    ssl_protocols       TLSv1.2 TLSv1.3;\n\n    root /var/www/web;\n}"
          }
        },
        "teacher_notes": "Čas: 5 min | Tip: V Apache na AlmaLinuxu vyžaduje HTTPS doinstalaci modulu mod_ssl (sudo dnf install -y mod_ssl)."
      },
      {
        "id": "slide-www-13",
        "title": "Shrnutí & Exit Ticket — který WWW server zvolíte?",
        "type": "theory",
        "content": {
          "bullet_points": [
            "<strong>Apache (httpd):</strong> Sdílený webhosting, tradiční PHP/WordPress nasazení, nutnost lokálních úprav přes <code>.htaccess</code>.",
            "<strong>Nginx:</strong> Vysoká zátěž, rychlé statické weby, produkční <strong>reverse proxy</strong> a load balancing před aplikačními servery.",
            "<strong>Caddy:</strong> Rychlé nasazení moderních webových služeb a Docker kontejnerů s bezúdržbovým automatickým HTTPS.",
            "<strong>Exit Ticket (3 min — zapište volbu + 2 technické důvody):</strong> 1) Školní PHP web se staršími <code>.htaccess</code> pravidly | 2) Zatížené Node.js API na <code>:3000</code> se statikou | 3) Interní Docker nástroj, kde chcete HTTPS za 2 minuty."
          ]
        },
        "teacher_notes": "Čas: 5 min | Klíč k Exit Ticketu: 1 -> Apache httpd (nativní podpora .htaccess a mod_rewrite), 2 -> Nginx (event-driven výkon pro statiku + robustní proxy_pass), 3 -> Caddy (3řádkový Caddyfile + automatické TLS / tls internal)."
      }
    ]
  },
  www_servers_v2: {
    title: "WWW servery — verze II: Apache (httpd), Nginx, Reverse Proxy, Caddy a HTTPS",
    subject: 'Počítačové sítě a serverové služby (4.Op)',
    author: 'Mgr. Filip Hanel',
    template: 'op2',
    op2_color_scheme: 'white',
    slides: [
      {
        "id": "slide-www2-1",
        "title": "1. Klient–server v síti: DNS, TCP/TLS a cesta požadavku",
        "type": "network_topology",
        "content": {
          "bullet_points": [
            "Klient (<code>192.168.10.11</code>) vždy aktivně otevírá spojení na port <code>80/TCP</code> (HTTP) nebo <code>443/TCP</code> (HTTPS).",
            "Pořadí navázání: překlad <strong>DNS / /etc/hosts</strong> → TCP handshake → (u HTTPS) TLS handshake → HTTP požadavek.",
            "Statický soubor čte server z disku; dynamický požadavek předává backendu (PHP-FPM, Node.js).",
            "<strong>Predikce:</strong> Na serveru neběží <code>httpd</code>, ale DNS záznam existuje. Ve kterém kroku diagramu spojení selže?"
          ],
          "mermaid_diagram": "sequenceDiagram\n    participant K as PC-01 (192.168.10.11)\n    participant D as DNS / hosts\n    participant S as AlmaLinux (192.168.10.50)\n    participant B as Disk / Backend\n    K->>D: Překlad intranet.skola.local\n    D-->>K: 192.168.10.50\n    K->>S: TCP + TLS + HTTP GET / (Host: intranet.skola.local)\n    S->>B: Čtení /var/www/intranet nebo proxy_pass\n    B-->>S: HTML / JSON\n    S-->>K: HTTP/1.1 200 OK"
        },
        "teacher_notes": "Čas: 4 min | Otázka pro třídu: Ve kterém kroku spojení selže, když httpd neběží? | Častá chyba: Studenti obviňují DNS, i když překlad proběhl správně. | Vzorová odpověď: DNS vrátí 192.168.10.50, selže až TCP handshake (server vrátí RST — Connection refused)."
      },
      {
        "id": "slide-www2-2",
        "title": "1. Anatomie HTTP požadavku, odpovědi a stavových kódů",
        "type": "code_walkthrough",
        "content": {
          "bullet_points": [
            "Hlavička <code>Host:</code> v HTTP/1.1 určuje cílovou doménu na sdílené IP adrese serveru.",
            "Klíčové kódy v labu: <code>200</code> OK, <code>301</code> přesměrování, <code>403</code> práva/SELinux, <code>404</code> cesta, <code>502</code> nedostupný backend.",
            "<strong>Otázka:</strong> Proč prohlížeč posílá <code>Host: intranet.skola.local</code>, když už navázal spojení na IP <code>192.168.10.50</code>?"
          ],
          "code": {
            "language": "bash",
            "highlight_lines": "2,3,7,8",
            "snippet": "# Požadavek klienta (HTTP Request)\nGET /index.html HTTP/1.1\nHost: intranet.skola.local\nUser-Agent: Mozilla/5.0 (X11; Linux x86_64) Firefox/135.0\n\n# Odpověď serveru (HTTP Response)\nHTTP/1.1 200 OK\nServer: Apache/2.4 (AlmaLinux)\nContent-Type: text/html; charset=utf-8"
          }
        },
        "teacher_notes": "Čas: 4 min | Otázka pro třídu: K čemu slouží hlavička Host:? | Častá chyba: Studenti se domnívají, že IP adresa jednoznačně určuje jeden web. | Vzorová odpověď: Jeden server s jednou IP adresou hostuje více webů (Name-based VirtualHost) a rozlišuje je právě podle hlavičky Host:."
      },
      {
        "id": "slide-www2-3",
        "title": "2. WWW klienti: Prohlížeče, podíly a diagnostika přes curl",
        "type": "terminal_output",
        "content": {
          "bullet_points": [
            "Grafičtí klienti: <strong>Chrome/Chromium</strong> (~65 %, Blink), <strong>Safari</strong> (~18 %, WebKit), <strong>Edge</strong> (~5 %), <strong>Mozilla Firefox</strong> (~3 %, Gecko).",
            "V administraci serverů je klíčový CLI klient <code>curl -I</code> a záložka <strong>DevTools → Network</strong> (hlavičky, cache, přesměrování).",
            "<strong>Úkol:</strong> Jak z terminálu otestuješ nový VirtualHost <code>moodle.skola.local</code> dřív, než správce vytvoří DNS záznam?"
          ],
          "terminal": {
            "command": "curl -I -H \"Host: moodle.skola.local\" http://192.168.10.50",
            "output": "HTTP/1.1 200 OK\nDate: Sun, 29 Nov 2026 20:10:12 GMT\nServer: Apache/2.4.62 (AlmaLinux)\nContent-Type: text/html; charset=UTF-8"
          }
        },
        "teacher_notes": "Čas: 4 min | Otázka pro třídu: Jak otestuješ VirtualHost bez DNS záznamu? | Častá chyba: Studenti mění globální DNS místo lokálního přepínače curl -H. | Vzorová odpověď: Příkazem curl -I -H \"Host: moodle.skola.local\" http://192.168.10.50 (nebo dočasným záznamem v /etc/hosts)."
      },
      {
        "id": "slide-www2-4",
        "title": "2. WWW servery: Architektura, podíly a uplatnění",
        "type": "table",
        "content": {
          "bullet_points": [
            "<strong>Rozhodni:</strong> Proč má smysl nasadit před starší PHP web na Apache ještě Nginx nebo Cloudflare?"
          ],
          "table": {
            "headers": [
              "WWW server",
              "Podíl (W3Techs)",
              "Architektura",
              "Typické uplatnění v praxi"
            ],
            "rows": [
              [
                "Nginx",
                "~34 %",
                "Event-driven smyčka (C10K)",
                "Vysoká návštěvnost, statika, reverse proxy, load balancer, kontejnery."
              ],
              [
                "Apache (httpd)",
                "~29 %",
                "Modulární (MPM event/prefork)",
                "Sdílený webhosting, CMS (WordPress), flexibilní .htaccess."
              ],
              [
                "Cloudflare Server",
                "~23 %",
                "Edge proxy / CDN",
                "WAF, ochrana proti DDoS a kešování před cílovým serverem."
              ],
              [
                "LiteSpeed",
                "~13 %",
                "Event-driven (čte .htaccess)",
                "Komerční a OpenLiteSpeed hosting s nativním HTTP/3."
              ],
              [
                "Microsoft IIS",
                "~5 %",
                "Integrovaný ve Windows Server",
                "Firemní intranety, ASP.NET, SSO přes Active Directory."
              ],
              [
                "Caddy",
                "< 1 % (rostoucí)",
                "Go (zero-config, ACME)",
                "Rychlé nasazení interních aplikací a Dockeru s automatickým HTTPS."
              ]
            ]
          }
        },
        "teacher_notes": "Čas: 5 min | Otázka pro třídu: Proč dávat Nginx/Cloudflare před Apache? | Častá chyba: Studenti se diví, že součet podílů přesahuje 100 %. | Vzorová odpověď: Řada webů kombinuje Edge/reverse proxy (rychlé odbavení statiky, TLS a DDoS ochrana) před aplikačním Apachem."
      },
      {
        "id": "slide-www2-5",
        "title": "3. Apache (httpd) na AlmaLinuxu: Instalace a cesty",
        "type": "terminal_output",
        "content": {
          "bullet_points": [
            "Na AlmaLinuxu (RHEL) se balíček i služba jmenují <code>httpd</code> (na Debianu/Ubuntu <code>apache2</code>).",
            "Cesty: <code>/etc/httpd/conf/httpd.conf</code> (hlavní), <code>/etc/httpd/conf.d/*.conf</code> (vhosty), <code>/var/log/httpd/</code> (logy).",
            "<strong>Predikce:</strong> <code>systemctl status httpd</code> hlásí <code>active</code>, lokální <code>curl localhost</code> funguje, ale z jiného PC v učebně vyprší čas. Kde je chyba?"
          ],
          "terminal": {
            "command": "sudo dnf install -y httpd && sudo systemctl enable --now httpd && sudo firewall-cmd --permanent --add-service={http,https} && sudo firewall-cmd --reload && sudo httpd -t",
            "output": "Created symlink /etc/systemd/system/multi-user.target.wants/httpd.service -> /usr/lib/systemd/system/httpd.service.\nsuccess\nsuccess\nSyntax OK"
          }
        },
        "teacher_notes": "Čas: 4 min | Otázka pro třídu: Proč spojení ze sítě vyprší, když lokálně web běží? | Častá chyba: Zapomenutý firewall-cmd --reload po --permanent. | Vzorová odpověď: Firewalld na AlmaLinuxu blokuje příchozí porty 80/443, dokud nejsou povoleny a pravidla znovunačtena."
      },
      {
        "id": "slide-www2-6",
        "title": "3. Labová past na AlmaLinuxu: 403 Forbidden (SELinux a práva)",
        "type": "terminal_output",
        "content": {
          "bullet_points": [
            "Weby ukládejte do <code>/var/www/</code> (kontext <code>httpd_sys_content_t</code>), nikdy je nepřesouvejte přes <code>mv</code> z <code>/home</code> (zachová <code>user_home_t</code>).",
            "Účet <code>apache</code> potřebuje právo průchodu (<code>+x</code>) na všech nadřazených složkách a čtení na souborech.",
            "<strong>Diagnostika:</strong> Nastavil jsi <code>chmod 755</code> na složce přesunuté z <code>/home/student/web</code>, přesto Apache vrací <code>403</code>. Který příkaz to odhalí a opraví?"
          ],
          "terminal": {
            "command": "ls -Zd /var/www/intranet && sudo restorecon -Rv /var/www/intranet",
            "output": "unconfined_u:object_r:user_home_t:s0 /var/www/intranet\nRelabeled /var/www/intranet from ...:user_home_t:s0 to ...:httpd_sys_content_t:s0"
          }
        },
        "teacher_notes": "Čas: 5 min | Otázka pro třídu: Jaký je rozdíl mezi cp a mv z hlediska SELinux kontextu? | Častá chyba: Studenti vypínají SELinux přes setenforce 0 místo opravy kontextu. | Vzorová odpověď: mv přenese původní kontext user_home_t ze zdrojové složky; diagnostika přes ls -Z a oprava přes restorecon -Rv /var/www/."
      },
      {
        "id": "slide-www2-7",
        "title": "3. Anatomie /etc/httpd/conf/httpd.conf",
        "type": "code_walkthrough",
        "content": {
          "bullet_points": [
            "Vlastní weby nevpisujte přímo do <code>httpd.conf</code> — vkládejte je čistě do <code>/etc/httpd/conf.d/*.conf</code>.",
            "<code>Options -Indexes</code> brání vypsání obsahu složky; výchozí <code>AllowOverride None</code> ignoruje <code>.htaccess</code>.",
            "<strong>Predikce:</strong> Co uvidí návštěvník na adrese <code>/zalohy/</code>, když chybí <code>index.html</code> a v <code>&lt;Directory&gt;</code> je <code>Options +Indexes</code>?"
          ],
          "code": {
            "language": "apache",
            "highlight_lines": "2,5,12,15,16,21",
            "snippet": "# Kořenová složka konfigurace a modulů Apache\nServerRoot \"/etc/httpd\"\n\n# Port, na kterém server naslouchá (lze uvést i IP:8080)\nListen 80\n\n# Uživatelský účet a skupina, pod kterou běží worker procesy\nUser apache\nGroup apache\n\n# Výchozí kořenová složka webových souborů (DocumentRoot)\nDocumentRoot \"/var/www/html\"\n\n<Directory \"/var/www/html\">\n    Options -Indexes +FollowSymLinks   # Zakáže výpis obsahu složky\n    AllowOverride None                 # Ignoruje .htaccess (rychlejší & bezpečnější)\n    Require all granted                # Povolí přístup všem klientům\n</Directory>\n\nDirectoryIndex index.html index.php    # Výchozí soubory v adresáři\nIncludeOptional conf.d/*.conf          # Načte všechny VirtualHost konfigurace"
          }
        },
        "teacher_notes": "Čas: 5 min | Otázka pro třídu: Co se stane při Options +Indexes bez index.html? | Častá chyba: Studenti upravují hlavní httpd.conf a pak se v něm nevyznají. | Vzorová odpověď: Apache vygeneruje veřejný seznam všech souborů ve složce /zalohy/ — bezpečnostní riziko úniku citlivých dat."
      },
      {
        "id": "slide-www2-8",
        "title": "3. Soubor .htaccess — flexibilita vs. výkonnostní daň",
        "type": "code_walkthrough",
        "content": {
          "bullet_points": [
            "Mění pravidla přímo v adresáři webu <strong>bez reloadu</strong> <code>httpd</code> — vyžaduje ale <code>AllowOverride All</code>.",
            "<strong>Výkonnostní daň:</strong> Apache při každém požadavku hledá <code>.htaccess</code> ve všech nadřazených složkách — na vlastním serveru patří pravidla do <code>conf.d/</code>.",
            "<strong>Diagnostika:</strong> Vložil jsi do <code>.htaccess</code> schválně chybný řádek <code>Nesmysl123</code>, ale web normálně běží (<code>200 OK</code>). Proč?"
          ],
          "code": {
            "language": "apache",
            "highlight_lines": "2,5-7,10,13-15",
            "snippet": "# Zákaz zobrazení seznamu souborů, pokud chybí index.html\nOptions -Indexes\n\n# Přesměrování veškerého provozu z HTTP na HTTPS (mod_rewrite)\nRewriteEngine On\nRewriteCond %{HTTPS} !=on\nRewriteRule ^ https://%{HTTP_HOST}%{REQUEST_URI} [L,R=301]\n\n# Vlastní chybová stránka pro nenalezené adresy\nErrorDocument 404 /chyby/404.html\n\n# Omezení přístupu do složky /admin pouze ze školní podsítě\n<RequireAll>\n    Require ip 192.168.10.0/24\n</RequireAll>"
          }
        },
        "teacher_notes": "Čas: 5 min | Otázka pro třídu: Proč neplatný řádek v .htaccess neshodil web chybou 500? | Častá chyba: Studenti ladí regulární výraz v RewriteRule, i když soubor Apache vůbec nečte. | Vzorová odpověď: V nadřazené konfiguraci je AllowOverride None, takže Apache .htaccess zcela ignoruje."
      },
      {
        "id": "slide-www2-9",
        "title": "3. VirtualHost a DocumentRoot (/etc/httpd/conf.d/)",
        "type": "code_walkthrough",
        "content": {
          "bullet_points": [
            "Každý web má vlastní <code>ServerName</code>, oddělený <code>DocumentRoot</code> (<code>/var/www/&lt;web&gt;</code>) a samostatné logy.",
            "<strong>Pravidlo fallbacku:</strong> První načtený VirtualHost v abecedním pořadí obslouží neznámé domény i přímý dotaz na IP adresu.",
            "<strong>Predikce:</strong> Klient zadá přímo <code>http://192.168.10.50</code> místo domény. Který ze dvou webů v ukázce Apache vrátí?"
          ],
          "code": {
            "language": "apache",
            "highlight_lines": "2,3,4,15,16,17",
            "snippet": "# /etc/httpd/conf.d/skola-vhosts.conf\n<VirtualHost *:80>\n    ServerName intranet.skola.local\n    DocumentRoot /var/www/intranet\n\n    <Directory \"/var/www/intranet\">\n        AllowOverride All\n        Require all granted\n    </Directory>\n\n    ErrorLog  /var/log/httpd/intranet_error.log\n    CustomLog /var/log/httpd/intranet_access.log combined\n</VirtualHost>\n\n<VirtualHost *:80>\n    ServerName moodle.skola.local\n    DocumentRoot /var/www/moodle\n</VirtualHost>"
          }
        },
        "teacher_notes": "Čas: 5 min | Otázka pro třídu: Který web dostane klient při přístupu přes IP? | Častá chyba: Studenti očekávají chybu 404. | Vzorová odpověď: Apache vrátí první definovaný VirtualHost (intranet.skola.local), protože slouží jako výchozí (default) fallback."
      },
      {
        "id": "slide-www2-10",
        "title": "4. Nginx na AlmaLinuxu: Event-driven model a cesty",
        "type": "terminal_output",
        "content": {
          "bullet_points": [
            "Model <code>1 master + N worker</code> (event-driven): tisíce souběžných spojení s minimální spotřebou RAM.",
            "Cesty: <code>/etc/nginx/nginx.conf</code> (pozor — obsahuje výchozí <code>server {}</code> na <code>:80</code>!) a <code>/etc/nginx/conf.d/*.conf</code>.",
            "Nginx <strong>nepodporuje .htaccess</strong> — všechna pravidla jsou centrálně v konfiguraci.",
            "<strong>Otázka:</strong> Proč tvůrci Nginxu záměrně vynechali podporu <code>.htaccess</code>?"
          ],
          "terminal": {
            "command": "sudo dnf install -y nginx && sudo systemctl enable --now nginx && sudo nginx -t && sudo systemctl reload nginx",
            "output": "nginx: the configuration file /etc/nginx/nginx.conf syntax is ok\nnginx: configuration file /etc/nginx/nginx.conf test is successful"
          }
        },
        "teacher_notes": "Čas: 4 min | Otázka pro třídu: Proč Nginx nemá .htaccess? | Častá chyba: Konflikt s výchozím blokem server {} v /etc/nginx/nginx.conf na AlmaLinuxu. | Vzorová odpověď: Bez .htaccess nemusí worker při každém požadavku prohledávat disk, což dramaticky zrychluje odezvu a zvyšuje propustnost."
      },
      {
        "id": "slide-www2-11",
        "title": "4. Nginx — konfigurace server {} a direktiva try_files",
        "type": "code_walkthrough",
        "content": {
          "bullet_points": [
            "Slovník z Apache: <code>&lt;VirtualHost&gt;</code> → <code>server {}</code>, <code>DocumentRoot</code> → <code>root</code>, <code>ServerName</code> → <code>server_name</code>.",
            "<code>try_files $uri $uri/ =404;</code> zkusí soubor, pak složku, a když neexistují, vrátí <code>404</code>.",
            "<strong>Predikce:</strong> Co udělá <code>systemctl reload nginx</code>, pokud zapomeneš středník <code>;</code> na konci řádku <code>root /var/www/web</code>?"
          ],
          "code": {
            "language": "nginx",
            "highlight_lines": "3,4,7,11,12",
            "snippet": "# /etc/nginx/conf.d/web.skola.local.conf\nserver {\n    listen 80;                         # TCP port (pro IPv6 také: listen [::]:80;)\n    server_name web.skola.local www.web.skola.local;\n\n    # Kořenová složka webu (obdoba DocumentRoot v Apache)\n    root /var/www/web;\n    index index.html index.htm;\n\n    # Výchozí směrování požadavků\n    location / {\n        try_files $uri $uri/ =404;\n    }\n\n    # Samostatné logy pro tento virtuální web\n    access_log /var/log/nginx/web_access.log;\n    error_log  /var/log/nginx/web_error.log;\n}"
          }
        },
        "teacher_notes": "Čas: 5 min | Otázka pro třídu: Co se stane při reloadu se syntaktickou chybou? | Častá chyba: Použití restart místo reload + nginx -t. | Vzorová odpověď: reload odmítne neplatnou konfiguraci a ponechá běžet starou verzi bez výpadku webu; restart by službu shodil."
      },
      {
        "id": "slide-www2-12",
        "title": "5. Architektura Reverse Proxy: Oddělení backendu od sítě",
        "type": "network_topology",
        "content": {
          "bullet_points": [
            "Aplikace (Node.js <code>:3000</code>, Python <code>:8000</code>) naslouchá jen na loopbacku <code>127.0.0.1</code> — veřejně stojí pouze Nginx.",
            "Nginx přebírá <strong>TLS terminaci (HTTPS)</strong>, statické soubory, kompresi a rozkládání zátěže (<code>upstream</code>).",
            "<strong>Otázka:</strong> V <code>ss -tulpn</code> běží Node na <code>127.0.0.1:3000</code> a Nginx na <code>0.0.0.0:443</code>. Proč je to bezpečnější než Node přímo na <code>:443</code>?"
          ],
          "mermaid_diagram": "flowchart LR\n    K[Klient / Prohlížeč] -->|HTTPS :443| N[Nginx Reverse Proxy\\n0.0.0.0:443]\n    N -->|HTTP loopback\\n127.0.0.1:3000| A[Node.js / Python App\\n127.0.0.1:3000]\n    N -->|Přímo z disku| S[Statika /var/www/assets]"
        },
        "teacher_notes": "Čas: 4 min | Otázka pro třídu: Proč nenechat Node.js přímo na :443? | Častá chyba: Aplikace běží pod rootem, aby mohla otevřít port < 1024. | Vzorová odpověď: Node běží bez root práv jen lokálně, TLS a omezení rychlosti/velikosti požadavků řeší odolný Nginx na hranici."
      },
      {
        "id": "slide-www2-13",
        "title": "5. Nginx proxy_pass, hlavičky a SELinux na AlmaLinuxu",
        "type": "code_walkthrough",
        "content": {
          "bullet_points": [
            "Bez hlaviček <code>Host</code> a <code>X-Real-IP</code> vidí backend v logu u každého uživatele jen IP <code>127.0.0.1</code>.",
            "Na AlmaLinuxu povolte odchozí spojení proxy v SELinuxu: <code>sudo setsebool -P httpd_can_network_connect 1</code>.",
            "<strong>Diagnostika:</strong> <code>curl http://127.0.0.1:3000</code> na serveru funguje, ale prohlížeč přes Nginx vrací <code>502 Bad Gateway</code>. Které 2 příkazy spustíš?"
          ],
          "code": {
            "language": "nginx",
            "highlight_lines": "7,8,9,10,11,12",
            "snippet": "# /etc/nginx/conf.d/app-proxy.conf\nserver {\n    listen 80;\n    server_name app.skola.local;\n\n    location / {\n        proxy_pass http://127.0.0.1:3000;\n        proxy_http_version 1.1;\n        proxy_set_header Host              $host;\n        proxy_set_header X-Real-IP         $remote_addr;\n        proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;\n        proxy_set_header X-Forwarded-Proto $scheme;\n    }\n}"
          }
        },
        "teacher_notes": "Čas: 5 min | Otázka pro třídu: Jak diagnostikovat 502 na AlmaLinuxu? | Častá chyba: Studenti hledají chybu v aplikaci místo SELinuxu a error_log. | Vzorová odpověď: 1) tail /var/log/nginx/error.log (Permission denied), 2) getsebool httpd_can_network_connect -> zapnout přes setsebool -P httpd_can_network_connect 1."
      },
      {
        "id": "slide-www2-14",
        "title": "6. HTTPS (TLS 1.3), certifikáty X.509 a Let's Encrypt",
        "type": "terminal_output",
        "content": {
          "bullet_points": [
            "<strong>3 pilíře HTTPS (port 443):</strong> důvěrnost (šifrování), integrita dat a autentizace serveru certifikátem X.509 od CA.",
            "<strong>Let's Encrypt (Certbot):</strong> zdarma na 90 dní s automatickou obnovou přes protokol <strong>ACME</strong> (vyžaduje veřejně dostupnou doménu na <code>:80/:443</code>).",
            "<strong>Predikce:</strong> Zkusíš ve školní učebně vystavit Let's Encrypt certifikát pro <code>intranet.skola.local</code>. Proč ACME selže?"
          ],
          "terminal": {
            "command": "sudo certbot --nginx -d web.skola.cz && curl -I https://web.skola.cz",
            "output": "Successfully received certificate.\nDeploying certificate to /etc/nginx/conf.d/web.skola.cz.conf\nHTTP/2 200\nstrict-transport-security: max-age=31536000"
          }
        },
        "teacher_notes": "Čas: 5 min | Otázka pro třídu: Proč Certbot selže na .local doméně? | Častá chyba: Studenti se snaží použít veřejnou CA pro soukromou školní doménu. | Vzorová odpověď: Doména .local není veřejná a servery Let's Encrypt se nedokážou připojit do školní LAN pro ověření vlastnictví — v labu použijeme interní CA nebo self-signed."
      },
      {
        "id": "slide-www2-15",
        "title": "6. Caddy — Caddyfile a automatické HTTPS v praxi",
        "type": "code_walkthrough",
        "content": {
          "bullet_points": [
            "Moderní server v Go (<code>/etc/caddy/Caddyfile</code>): automatické ACME HTTPS, přesměrování <code>80 → 443</code> i <code>HTTP/3</code> v základu.",
            "Pro školní lab (<code>*.skola.local</code> za NATem) stačí do bloku přidat jediný řádek <code>tls internal</code>.",
            "<strong>Porovnání:</strong> Caddy zvládne HTTPS proxy na 3 řádcích místo ~25 řádků v Nginxu + Certbotu. Kdy přesto zvolíš Nginx?"
          ],
          "code": {
            "language": "nginx",
            "highlight_lines": "3,4,5,9,10",
            "snippet": "# /etc/caddy/Caddyfile\n# 1) Statický web s automatickým HTTPS (v labu pro .local přidej: tls internal)\nweb.skola.cz {\n    root * /var/www/web\n    file_server\n}\n\n# 2) Reverse proxy před lokální aplikací (automatické TLS + hlavičky)\napp.skola.cz {\n    reverse_proxy 127.0.0.1:3000\n}"
          }
        },
        "teacher_notes": "Čas: 4 min | Otázka pro třídu: Kdy zvolit Nginx místo Caddy? | Častá chyba: Zapomenuté tls internal na neveřejné doméně v labu. | Vzorová odpověď: Nginx vítězí při extrémním ladění výkonu, pokročilém kešování/rate-limitingu, velkých enterprise týmech a starších ekosystémech."
      },
      {
        "id": "slide-www2-16",
        "title": "7. Rozhodovací matice: Apache vs. Nginx vs. Caddy",
        "type": "table",
        "content": {
          "bullet_points": [
            "<strong>Skupinový úkol (5 min):</strong> Vyber a obhaj server pro: (A) školní WordPress vyžadující <code>.htaccess</code>, (B) zátěžové Node.js API v kontejneru, (C) rychlou interní webovou aplikaci v labu s HTTPS bez Certbotu."
          ],
          "table": {
            "headers": [
              "Server",
              "Kdy zvolit",
              "Hlavní výhoda",
              "Hlavní limit"
            ],
            "rows": [
              [
                "Apache (httpd)",
                "Sdílený hosting, starší PHP/CMS",
                "Podpora .htaccess, obrovské množství modulů",
                "Vyšší režie paměti při tisícovkách spojení"
              ],
              [
                "Nginx",
                "Produkční proxy, statika, vysoká zátěž",
                "Event-driven výkon, nízká RAM, pokročilý load balancing",
                "Žádný .htaccess, ruční nastavení Certbotu pro TLS"
              ],
              [
                "Caddy",
                "Kontejnery, microservices, rychlý lab",
                "Plně automatické HTTPS (ACME / tls internal), 3řádkový config",
                "Menší rozšíření v klasických enterprise instalacích"
              ]
            ]
          }
        },
        "teacher_notes": "Čas: 6 min | Otázka pro třídu: Obhajoba 3 scénářů (A, B, C). | Častá chyba: Odpověď „Nginx je vždy nejlepší“. | Vzorová odpověď: (A) Apache kvůli .htaccess; (B) Nginx pro vysokou zátěž a ladění proxy; (C) Caddy s tls internal pro minimální údržbu."
      }
    ]
  }
};
