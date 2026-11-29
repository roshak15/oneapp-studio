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
    slides: [
      {
        "id": "slide-www-1",
        "title": "1. Architektura klient–server a průběh HTTP požadavku",
        "type": "network_topology",
        "content": {
          "bullet_points": [
            "<strong>Klient (prohlížeč / CLI)</strong> vždy aktivně zahajuje spojení; <strong>WWW server</strong> pasivně naslouchá na portu <code>80/TCP</code> (HTTP) nebo <code>443/TCP</code> (HTTPS).",
            "Před spojením proběhne překlad domény přes <strong>DNS</strong> na IP adresu, poté TCP 3-way handshake a u HTTPS i <strong>TLS handshake</strong>.",
            "Klient odešle <code>HTTP Request</code> (metoda <code>GET/POST</code>, hlavička <code>Host:</code>); server vrátí <code>HTTP Response</code> se stavovým kódem (<code>200</code>, <code>301</code>, <code>403</code>, <code>404</code>, <code>502</code>).",
            "Statický obsah (HTML, CSS, obrázky) server čte přímo z disku (<code>DocumentRoot</code>); dynamický obsah předává backendu (PHP-FPM, Node.js, Python)."
          ],
          "mermaid_diagram": "sequenceDiagram\n    participant K as Klient (Prohlížeč)\n    participant D as DNS Server\n    participant S as WWW Server (:80/:443)\n    participant B as Disk / Backend\n    K->>D: Překlad www.skola.local (A / AAAA)\n    D-->>K: IP adresa serveru\n    K->>S: TCP + TLS handshake + HTTP GET / (Host: www.skola.local)\n    S->>B: Načtení z DocumentRoot nebo proxy_pass\n    B-->>S: HTML / JSON odpověď\n    S-->>K: HTTP/2 200 OK + obsah stránky"
        },
        "teacher_notes": "Čas: 5 min | Otázka pro třídu: Proč je hlavička Host: v HTTP/1.1 povinná? | Vzorová odpověď: Aby server s jednou IP adresou poznal, který virtuální web (VirtualHost) má klientovi vrátit."
      },
      {
        "id": "slide-www-2",
        "title": "2. WWW klienti — prohlížeče, jádra a CLI nástroje",
        "type": "table",
        "content": {
          "table": {
            "headers": [
              "WWW klient",
              "Vykreslovací jádro",
              "Podíl (globálně)",
              "Typické uplatnění v praxi"
            ],
            "rows": [
              [
                "Google Chrome / Chromium",
                "Blink + V8",
                "~65 %",
                "Dominantní prohlížeč, silné DevTools (záložka Network pro ladění HTTP)."
              ],
              [
                "Apple Safari",
                "WebKit",
                "~18 %",
                "Výchozí prohlížeč na macOS, iOS a iPadOS; klíčový pro mobilní weby."
              ],
              [
                "Microsoft Edge",
                "Blink (Chromium)",
                "~5 %",
                "Firemní stanice s Windows, integrace s Active Directory / Microsoft 365."
              ],
              [
                "Mozilla Firefox",
                "Gecko",
                "~3 %",
                "Nezávislý open-source prohlížeč, standard na Linuxu, důraz na soukromí."
              ],
              [
                "curl / wget / Postman",
                "CLI / API klient",
                "Diagnostika & CI",
                "Testování hlaviček (curl -I), skriptování, ověřování TLS certifikátů a REST API."
              ]
            ]
          }
        },
        "teacher_notes": "Čas: 4 min | Tip do výuky: Ukažte v terminálu rozdíl mezi curl -I http://... (hlavičky) a DevTools -> Network v prohlížeči."
      },
      {
        "id": "slide-www-3",
        "title": "2. WWW servery — uplatnění a podíl na internetu",
        "type": "table",
        "content": {
          "table": {
            "headers": [
              "WWW server",
              "Podíl (W3Techs)",
              "Architektura",
              "Kde se nejčastěji uplatňuje"
            ],
            "rows": [
              [
                "Nginx",
                "~34 %",
                "Event-driven (asynchronní)",
                "Vysoká návštěvnost, statický obsah, reverse proxy, load balancer, kontejnery."
              ],
              [
                "Apache HTTP Server (httpd)",
                "~29 %",
                "Modulární (MPM event/prefork)",
                "Klasický sdílený webhosting, CMS (WordPress), flexibilní .htaccess."
              ],
              [
                "Cloudflare Server",
                "~23 %",
                "Globální Edge / CDN",
                "Ochrana před DDoS, WAF, kešování a reverzní proxy před cílovým serverem."
              ],
              [
                "LiteSpeed",
                "~13 %",
                "Event-driven (kompat. s Apache)",
                "Placený i OpenLiteSpeed hosting s nativním HTTP/3 a čtením .htaccess."
              ],
              [
                "Microsoft IIS",
                "~5 %",
                "Integrovaný ve Windows Server",
                "Podnikové intranety, ASP.NET / .NET aplikace, autentizace přes Active Directory."
              ],
              [
                "Caddy",
                "< 1 % (rostoucí)",
                "Go (moderní, zero-config)",
                "Rychlé nasazení interních aplikací a Dockeru s plně automatickým HTTPS."
              ]
            ]
          }
        },
        "teacher_notes": "Čas: 5 min | Poznámka: Součet podílů na W3Techs přesahuje 100 %, protože řada webů používá kombinaci (např. Cloudflare nebo Nginx před Apachem)."
      },
      {
        "id": "slide-www-4",
        "title": "3. Apache (httpd) na AlmaLinuxu — instalace a cesty",
        "type": "terminal_output",
        "content": {
          "bullet_points": [
            "Na AlmaLinuxu (RHEL rodina) se balíček i služba jmenují <code>httpd</code> (na Debianu/Ubuntu <code>apache2</code>).",
            "Hlavní konfigurace: <code>/etc/httpd/conf/httpd.conf</code> | Virtuální weby: <code>/etc/httpd/conf.d/*.conf</code>.",
            "Výchozí <strong>DocumentRoot</strong>: <code>/var/www/html</code> | Logy: <code>/var/log/httpd/access_log</code> a <code>error_log</code>.",
            "Po každé změně ověřte syntaxi příkazem <code>httpd -t</code> a nezapomeňte na <code>firewalld</code> a SELinux (<code>httpd_sys_content_t</code>)."
          ],
          "terminal": {
            "command": "sudo dnf install -y httpd && sudo systemctl enable --now httpd && sudo firewall-cmd --permanent --add-service={http,https} && sudo firewall-cmd --reload && sudo httpd -t",
            "output": "Created symlink /etc/systemd/system/multi-user.target.wants/httpd.service -> /usr/lib/systemd/system/httpd.service.\nsuccess\nsuccess\nSyntax OK"
          }
        },
        "teacher_notes": "Čas: 6 min | Častá chyba: Studenti vytvoří složku v /home místo /var/www a narazí na 403 Forbidden kvůli SELinuxu a právům průchodu (+x)."
      },
      {
        "id": "slide-www-5",
        "title": "3. Šablona /etc/httpd/conf/httpd.conf s popisem",
        "type": "code_walkthrough",
        "content": {
          "bullet_points": [
            "<code>ServerRoot</code> určuje kořen konfigurace; <code>Listen 80</code> definuje TCP port.",
            "<code>DocumentRoot</code> nastavuje kořenovou složku webu na disku (<code>/var/www/html</code>).",
            "Blok <code>&lt;Directory&gt;</code> řídí oprávnění přístupu (<code>Require all granted</code>) a chování <code>.htaccess</code> (<code>AllowOverride</code>).",
            "<code>IncludeOptional conf.d/*.conf</code> automaticky načte všechny soubory virtuálních hostitelů."
          ],
          "code": {
            "language": "apache",
            "highlight_lines": "2,5,8,11,14,19",
            "snippet": "# Kořenová složka konfigurace a modulů Apache\nServerRoot \"/etc/httpd\"\n\n# Port, na kterém server naslouchá (lze uvést i IP:8080)\nListen 80\n\n# Uživatelský účet a skupina, pod kterou běží worker procesy\nUser apache\nGroup apache\n\n# Výchozí kořenová složka webových souborů (DocumentRoot)\nDocumentRoot \"/var/www/html\"\n\n<Directory \"/var/www/html\">\n    Options -Indexes +FollowSymLinks   # Zakáže výpis obsahu složky\n    AllowOverride None                 # Ignoruje .htaccess (rychlejší & bezpečnější)\n    Require all granted                # Povolí přístup všem klientům\n</Directory>\n\nDirectoryIndex index.html index.php    # Výchozí soubory v adresáři\nIncludeOptional conf.d/*.conf          # Načte všechny VirtualHost konfigurace"
          }
        },
        "teacher_notes": "Čas: 7 min | Doporučení: Zdůrazněte rozdíl mezi AllowOverride None (výchozí na AlmaLinuxu) a AllowOverride All (nutné pro .htaccess)."
      },
      {
        "id": "slide-www-6",
        "title": "3. Soubor .htaccess v Apache — přepis pravidel za běhu",
        "type": "code_walkthrough",
        "content": {
          "bullet_points": [
            "<code>.htaccess</code> umožňuje měnit nastavení přímo v adresáři webu <strong>bez restartu služby</strong> <code>httpd</code>.",
            "Funguje pouze tehdy, pokud má daná složka v <code>httpd.conf</code> nebo VirtualHostu povoleno <code>AllowOverride All</code>.",
            "<strong>Nevýhoda:</strong> Apache hledá <code>.htaccess</code> v každé nadřazené složce při každém HTTP požadavku -> nižší výkon.",
            "Na vlastním serveru dávejte pravidla raději přímo do <code>/etc/httpd/conf.d/*.conf</code>; <code>.htaccess</code> používejte na sdíleném hostingu."
          ],
          "code": {
            "language": "apache",
            "highlight_lines": "2,5-7,10,13-15",
            "snippet": "# Zákaz zobrazení seznamu souborů, pokud chybí index.html\nOptions -Indexes\n\n# Přesměrování veškerého provozu z HTTP na HTTPS (mod_rewrite)\nRewriteEngine On\nRewriteCond %{HTTPS} !=on\nRewriteRule ^ https://%{HTTP_HOST}%{REQUEST_URI} [L,R=301]\n\n# Vlastní chybová stránka pro nenalezené adresy\nErrorDocument 404 /chyby/404.html\n\n# Omezení přístupu do složky /admin pouze ze školní podsítě\n<RequireAll>\n    Require ip 192.168.10.0/24\n</RequireAll>"
          }
        },
        "teacher_notes": "Čas: 6 min | Otázka pro třídu: Co se stane, když do .htaccess vložíte pravidlo, ale v httpd.conf je AllowOverride None? | Odpověď: Apache soubor .htaccess zcela ignoruje."
      },
      {
        "id": "slide-www-7",
        "title": "3. VirtualHost a DocumentRoot v Apache (/etc/httpd/conf.d/)",
        "type": "code_walkthrough",
        "content": {
          "bullet_points": [
            "Jeden server obslouží desítky webů díky blokům <code>&lt;VirtualHost *:80&gt;</code> (rozlišení dle DNS <code>ServerName</code>, portu nebo IP).",
            "Každý web má vlastní oddělenou cestu <strong>DocumentRoot</strong> (např. <code>/var/www/intranet</code>) i vlastní logy.",
            "Složku založte s právy čtení pro uživatele <code>apache</code> a v případě přesunu obnovte SELinux: <code>restorecon -Rv /var/www</code>."
          ],
          "code": {
            "language": "apache",
            "highlight_lines": "2,4,6,14,16",
            "snippet": "# /etc/httpd/conf.d/skola-vhosts.conf\n<VirtualHost *:80>\n    ServerName intranet.skola.local\n    DocumentRoot /var/www/intranet\n\n    <Directory \"/var/www/intranet\">\n        AllowOverride All\n        Require all granted\n    </Directory>\n\n    ErrorLog  /var/log/httpd/intranet_error.log\n    CustomLog /var/log/httpd/intranet_access.log combined\n</VirtualHost>\n\n<VirtualHost *:80>\n    ServerName moodle.skola.local\n    DocumentRoot /var/www/moodle\n</VirtualHost>"
          }
        },
        "teacher_notes": "Čas: 7 min | Praktický tip: Po uložení vždy spusťte sudo httpd -t && sudo systemctl reload httpd a v /etc/hosts na klientovi přidejte záznamy pro test."
      },
      {
        "id": "slide-www-8",
        "title": "4. Nginx na AlmaLinuxu — architektura, cesty a zásady",
        "type": "theory",
        "content": {
          "bullet_points": [
            "<strong>Event-driven architektura:</strong> 1 řídicí proces (<code>master</code>) + několik pracovních procesů (<code>worker</code>) obsluhuje tisíce spojení s minimální RAM.",
            "<strong>Instalace na AlmaLinuxu:</strong> <code>sudo dnf install -y nginx && sudo systemctl enable --now nginx</code>.",
            "<strong>Klíčové cesty:</strong> hlavní soubor <code>/etc/nginx/nginx.conf</code>, virtuální hostitelé <code>/etc/nginx/conf.d/*.conf</code>, výchozí <code>root</code> je <code>/usr/share/nginx/html</code> (v praxi často <code>/var/www/&lt;web&gt;</code>).",
            "<strong>Žádný .htaccess:</strong> Nginx soubory <code>.htaccess</code> záměrně nepodporuje — všechna pravidla patří do <code>conf.d</code> (rychlejší zpracování požadavků).",
            "<strong>Kontrola a přenačtení bez výpadku:</strong> <code>sudo nginx -t && sudo systemctl reload nginx</code>."
          ]
        },
        "teacher_notes": "Čas: 5 min | Srovnání: Zatímco Apache má <VirtualHost>, Nginx používá blok server { ... } a místo DocumentRoot direktivu root."
      },
      {
        "id": "slide-www-9",
        "title": "4. Nginx — konfigurace server {} (VirtualHost & root)",
        "type": "code_walkthrough",
        "content": {
          "bullet_points": [
            "Hlavní <code>/etc/nginx/nginx.conf</code> nastavuje <code>worker_processes auto;</code> a uvnitř bloku <code>http {}</code> načítá <code>include /etc/nginx/conf.d/*.conf;</code>.",
            "Každý virtuální web má vlastní soubor v <code>/etc/nginx/conf.d/</code> s blokem <code>server {}</code>.",
            "Direktiva <code>try_files $uri $uri/ =404;</code> bezpečně ověří existenci souboru/adresáře, jinak vrátí 404."
          ],
          "code": {
            "language": "nginx",
            "highlight_lines": "3,4,7,11,16",
            "snippet": "# /etc/nginx/conf.d/web.skola.local.conf\nserver {\n    listen 80;                         # TCP port (pro IPv6 také: listen [::]:80;)\n    server_name web.skola.local www.web.skola.local;\n\n    # Kořenová složka webu (obdoba DocumentRoot v Apache)\n    root /var/www/web;\n    index index.html index.htm;\n\n    # Výchozí směrování požadavků\n    location / {\n        try_files $uri $uri/ =404;\n    }\n\n    # Samostatné logy pro tento virtuální web\n    access_log /var/log/nginx/web_access.log;\n    error_log  /var/log/nginx/web_error.log;\n}"
          }
        },
        "teacher_notes": "Čas: 7 min | Častá chyba: Zapomenutý středník (;) na konci řádku v Nginx konfiguraci — vždy ověřujte přes nginx -t."
      },
      {
        "id": "slide-www-10",
        "title": "5. Nginx jako Reverse Proxy před aplikačním serverem",
        "type": "code_walkthrough",
        "content": {
          "bullet_points": [
            "Aplikace (Node.js na <code>:3000</code>, Python/Gunicorn na <code>:8000</code>) běží lokálně na <code>127.0.0.1</code> — veřejně vystavíme jen <strong>Nginx</strong>.",
            "Nginx přebírá šifrování (<strong>TLS terminace</strong>), kompresi, kešování statiky i rozkládání zátěže (<code>upstream</code>).",
            "Hlavičky <code>X-Real-IP</code> a <code>X-Forwarded-Proto</code> předají backendu skutečnou IP klienta a původní protokol.",
            "<strong>AlmaLinux SELinux:</strong> pro odchozí spojení proxy povolte <code>sudo setsebool -P httpd_can_network_connect 1</code>!"
          ],
          "code": {
            "language": "nginx",
            "highlight_lines": "7,8,9,10,11",
            "snippet": "# /etc/nginx/conf.d/app-proxy.conf\nserver {\n    listen 80;\n    server_name app.skola.local;\n\n    location / {\n        proxy_pass http://127.0.0.1:3000;\n        proxy_http_version 1.1;\n        proxy_set_header Host              $host;\n        proxy_set_header X-Real-IP         $remote_addr;\n        proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;\n        proxy_set_header X-Forwarded-Proto $scheme;\n    }\n}"
          }
        },
        "teacher_notes": "Čas: 7 min | Zlaté pravidlo pro AlmaLinux: Pokud Nginx vrací 502 Bad Gateway, i když Node.js na :3000 běží, zkontrolujte SELinux (httpd_can_network_connect)."
      },
      {
        "id": "slide-www-11",
        "title": "5. Caddy — moderní server a automatické HTTPS",
        "type": "code_walkthrough",
        "content": {
          "bullet_points": [
            "<strong>Caddy</strong> je moderní WWW server a reverse proxy napsaný v jazyce Go s minimalistickou konfigurací <code>/etc/caddy/Caddyfile</code>.",
            "<strong>Automatické HTTPS:</strong> pro každou veřejnou doménu sám přes protokol <strong>ACME</strong> (Let's Encrypt) získá a obnovuje TLS certifikát.",
            "Automaticky přesměruje <code>HTTP (80)</code> -> <code>HTTPS (443)</code> a zapne <code>HTTP/2</code> i <code>HTTP/3</code> bez ručního Certbotu.",
            "Pro lokální školní domény (<code>*.local</code>) umí vystavit vlastní interní certifikát (<code>tls internal</code>)."
          ],
          "code": {
            "language": "nginx",
            "highlight_lines": "2,3,4,8,9",
            "snippet": "# /etc/caddy/Caddyfile\n# 1) Statický web s automatickým HTTPS\nweb.skola.cz {\n    root * /var/www/web\n    file_server\n}\n\n# 2) Reverse proxy před lokální aplikací (automatické TLS + hlavičky)\napp.skola.cz {\n    reverse_proxy 127.0.0.1:3000\n}"
          }
        },
        "teacher_notes": "Čas: 6 min | Porovnání: Co v Nginxu vyžaduje 25 řádků konfigurace + instalaci Certbotu, zvládne Caddy na 3 řádcích."
      },
      {
        "id": "slide-www-12",
        "title": "5. HTTPS (TLS 1.3), certifikáty a volba serveru v praxi",
        "type": "theory",
        "content": {
          "bullet_points": [
            "<strong>HTTPS = HTTP nad TLS (port 443):</strong> zajišťuje <em>důvěrnost</em> (šifrování), <em>integritu</em> (ochrana proti úpravě) a <em>autentizaci serveru</em> (certifikát X.509 od důvěryhodné CA).",
            "<strong>Let's Encrypt (Certbot):</strong> bezplatné důvěryhodné certifikáty na 90 dní s automatickou obnovou (<code>sudo certbot --nginx -d domena.cz</code> nebo <code>--apache</code>).",
            "<strong>Kdy zvolit Apache (httpd):</strong> sdílený webhosting, potřeba <code>.htaccess</code>, klasické PHP aplikace.",
            "<strong>Kdy zvolit Nginx:</strong> vysoká zátěž, statické soubory, produkční <strong>reverse proxy</strong> a load balancing.",
            "<strong>Kdy zvolit Caddy:</strong> rychlé nasazení moderních webových aplikací a kontejnerů, kde chcete bezúdržbové HTTPS ihned."
          ]
        },
        "teacher_notes": "Čas: 5 min | Shrnutí do sešitu: Nechte studenty vybrat vhodný server pro 3 scénáře (školní WordPress, vysoko-zátěžové API v Node.js, rychlý Docker microservice)."
      }
    ]
  }
};
