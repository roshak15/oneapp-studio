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
        "title": "WWW servery — zadání a cíle dvouhodinovky",
        "type": "theory",
        "content": {
          "bullet_points": [
            "<strong>Scénář:</strong> 1 server AlmaLinux, 1 IP — statika, PHP (<code>.htaccess</code>) i Node.js <code>:3000</code> pod HTTPS.",
            "<strong>Nasadit (Aplikovat):</strong> Apache (<code>httpd</code>), Nginx (<code>server {}</code>, <code>proxy_pass</code>) a <code>Caddyfile</code>.",
            "<strong>Řešit (Analyzovat):</strong> Odhalit chyby <code>403</code>, <code>404</code>, <code>502</code> (vč. SELinuxu) a zdůvodnit výběr.",
            "<strong>Rozcvička (1 min):</strong> Které TCP porty používá HTTP/HTTPS a k čemu slouží DNS záznam <code>A</code>?"
          ]
        },
        "teacher_notes": "Čas: 4 min (celkový blok 90 min s praktickou konfigurací) | Vstupní check: Porty 80/TCP a 443/TCP, DNS A/AAAA překládá doménu na IP adresu serveru. | Kontext: Jeden server musí bezpečně obsloužit statické weby, PHP intranet s .htaccess i Node.js aplikaci pod HTTPS."
      },
      {
        "id": "slide-www-1",
        "title": "1. Architektura klient–server a HTTP/HTTPS spojení",
        "type": "network_topology",
        "content": {
          "bullet_points": [
            "<strong>Role:</strong> Klient spojení zahajuje; server naslouchá na <code>80/TCP</code> nebo <code>443/TCP</code>.",
            "<strong>Postup:</strong> DNS → TCP handshake → TLS (HTTPS) → HTTP požadavek a odpověď.",
            "<strong>Hlavička <code>Host:</code>:</strong> Určí virtuální web na sdílené IP adrese serveru."
          ],
          "mermaid_diagram": "flowchart LR\n    D[1. DNS A/AAAA] --> K[2. Klient: TCP + TLS]\n    K -->|3. GET + Host:| S[4. WWW Server]\n    S -->|5. Čtení / proxy| B[Disk / Backend]"
        },
        "teacher_notes": "Čas: 5 min | Aktivizační otázka: Proč na jednom portu :80 nemůže naslouchat Apache i Nginx současně, ale jediný z nich obslouží 50 různých domén? | Vzorová odpověď: Port 80 na jedné IP adrese může v jádře držet jen jedna služba (socket), ale uvnitř HTTP požadavku si tato služba přečte hlavičku Host: a vybere správný VirtualHost."
      },
      {
        "id": "slide-www-2",
        "title": "2. WWW klienti — prohlížeče, jádra a CLI diagnostika",
        "type": "table",
        "content": {
          "bullet_points": [
            "<strong>StatCounter Global:</strong> Dominuje <code>Blink</code>; v ČR na desktopu silnější Firefox.",
            "<strong>CLI nástroje správce:</strong> <code>curl -vI</code> a <code>wget</code> pro kontrolu hlaviček a TLS přes SSH."
          ],
          "table": {
            "headers": [
              "WWW prohlížeč",
              "Jádro + JS engine",
              "Podíl",
              "Typické uplatnění"
            ],
            "rows": [
              [
                "Google Chrome / Chromium",
                "Blink + V8",
                "~65 %",
                "Multiplatformní standard, DevTools (Network)"
              ],
              [
                "Apple Safari",
                "WebKit + JavaScriptCore",
                "~18 %",
                "Výchozí na iOS, iPadOS a macOS"
              ],
              [
                "Microsoft Edge",
                "Blink + V8",
                "~5 %",
                "Firemní Windows, integrace M365 / AD"
              ],
              [
                "Mozilla Firefox",
                "Gecko + SpiderMonkey",
                "~3 %",
                "Nezávislý open-source, standard na Linuxu"
              ]
            ]
          }
        },
        "teacher_notes": "Čas: 4 min | Mini-úkol: Kdy při ladění serveru použijete curl -vI http://domena místo běžného prohlížeče? | Vzorová odpověď: Na serveru bez GUI přes SSH, pro okamžité ověření stavového kódu (301/403/502) bez mezipaměti (cache) prohlížeče. Pro testování REST API doplňte Postman/Insomnia."
      },
      {
        "id": "slide-www-3",
        "title": "2. WWW servery — podíly (W3Techs) a uplatnění",
        "type": "table",
        "content": {
          "bullet_points": [
            "<strong>Součet &gt; 100 %:</strong> Cloudflare je Edge CDN/proxy před cílovým origin serverem."
          ],
          "table": {
            "headers": [
              "WWW server",
              "Podíl",
              "Architektura",
              "Hlavní uplatnění"
            ],
            "rows": [
              [
                "Nginx",
                "~34 %",
                "Event-driven",
                "Vysoká zátěž, statika, reverse proxy"
              ],
              [
                "Apache (httpd)",
                "~29 %",
                "Modulární (MPM)",
                "Sdílený hosting, PHP/CMS, .htaccess"
              ],
              [
                "Cloudflare",
                "~23 %",
                "Edge CDN / WAF",
                "DDoS ochrana a kešování před originem"
              ],
              [
                "LiteSpeed / OpenLS",
                "~13 %",
                "Event-driven",
                "Rychlý hosting, HTTP/3, .htaccess (komerční)"
              ],
              [
                "Microsoft IIS",
                "~5 %",
                "Windows Server",
                "Podnikové intranety, ASP.NET, AD"
              ],
              [
                "Caddy",
                "< 1 %",
                "Go (auto-HTTPS)",
                "Moderní weby, Docker, automatické TLS"
              ]
            ]
          }
        },
        "teacher_notes": "Čas: 5 min | Otázka: Který server ze seznamu si na AlmaLinux jako běžný origin démon nenainstalujete a proč? | Vzorová odpověď: Cloudflare (cloudová proxy služba) a Microsoft IIS (vázaný na Windows Server). | Detail k LiteSpeed: Komerční edice plně čte Apache .htaccess, OpenLiteSpeed podporuje jen rewrite pravidla."
      },
      {
        "id": "slide-www-4",
        "title": "3. Apache (httpd) na AlmaLinuxu — instalace a cesty",
        "type": "terminal_output",
        "content": {
          "bullet_points": [
            "<strong>Název na RHEL/AlmaLinuxu:</strong> Balíček i služba <code>httpd</code> (na Debianu <code>apache2</code>).",
            "<strong>Cesty:</strong> <code>/etc/httpd/conf/httpd.conf</code> | <code>conf.d/*.conf</code> | obsah <code>/var/www/html</code>.",
            "<strong>Postup:</strong> <code>httpd -t</code> → <code>enable --now</code> → <code>firewalld</code> → <code>httpd_sys_content_t</code>."
          ],
          "terminal": {
            "command": "sudo dnf install -y httpd && sudo httpd -t && sudo systemctl enable --now httpd && sudo firewall-cmd --permanent --add-service={http,https} && sudo firewall-cmd --reload",
            "output": "Syntax OK\nCreated symlink /etc/systemd/system/multi-user.target.wants/httpd.service -> /usr/lib/systemd/system/httpd.service.\nsuccess\nsuccess"
          }
        },
        "teacher_notes": "Čas: 6 min | Logy: /var/log/httpd/ (error_log, access_log). | Častá chyba: Studenti umístí web do /home/uzivatel/web (nebo jej přesunou přes mv) a dostanou 403 Forbidden kvůli chybějícímu právu průchodu (+x) a SELinux kontextu user_home_t."
      },
      {
        "id": "slide-www-5",
        "title": "3. Hlavní konfigurace /etc/httpd/conf/httpd.conf",
        "type": "code_walkthrough",
        "content": {
          "bullet_points": [
            "<strong>Základ:</strong> <code>ServerRoot</code>, <code>Listen 80</code>, účet <code>apache</code> a kořenová složka <code>DocumentRoot</code>.",
            "<strong>Práva a weby:</strong> <code>&lt;Directory&gt;</code> řídí přístup a override; <code>IncludeOptional</code> načte <code>conf.d/</code>."
          ],
          "code": {
            "language": "apache",
            "highlight_lines": "1,2,3,5,6,9",
            "snippet": "ServerRoot \"/etc/httpd\"\nListen 80\nDocumentRoot \"/var/www/html\"\n<Directory \"/var/www/html\">\n    Options -Indexes +FollowSymLinks\n    AllowOverride None\n    Require all granted\n</Directory>\nIncludeOptional conf.d/*.conf"
          }
        },
        "teacher_notes": "Čas: 7 min | Kontext: Výchozí soubor na AlmaLinuxu má ~350 řádků včetně User apache, Group apache a DirectoryIndex index.html index.php. | Otázka: Proč v produkčním <Directory> uvádíme Options -Indexes místo výchozího Indexes? | Vzorová odpověď: Zabrání automatickému vypsání seznamu všech souborů ve složce (Directory Listing), pokud v ní chybí index.html."
      },
      {
        "id": "slide-www-6",
        "title": "3. Soubor .htaccess — lokální pravidla bez restartu",
        "type": "code_walkthrough",
        "content": {
          "bullet_points": [
            "<strong>Podmínka:</strong> Vyžaduje <code>AllowOverride All</code> (výchozí <code>None</code> soubor tiše ignoruje).",
            "<strong>Výkon vs. praxe:</strong> Hledá se v každé složce — na vlastním serveru pište do <code>conf.d/</code>."
          ],
          "code": {
            "language": "apache",
            "highlight_lines": "1,2-4,5-7,8,9",
            "snippet": "Options -Indexes\nRewriteEngine On\nRewriteCond %{HTTPS} !=on\nRewriteRule ^ https://%{HTTP_HOST}%{REQUEST_URI} [L,R=301]\nRewriteCond %{REQUEST_FILENAME} !-f\nRewriteCond %{REQUEST_FILENAME} !-d\nRewriteRule ^ index.php [L]\nErrorDocument 404 /chyby/404.html\nRequire ip 192.168.10.0/24"
          }
        },
        "teacher_notes": "Čas: 6 min | Predikce pro třídu: Vložíte tento .htaccess do /var/www/html na čerstvém AlmaLinuxu. Přesměruje se HTTP na HTTPS? | Vzorová odpověď: Nepřesměruje! Čerstvý AlmaLinux má pro /var/www/html nastaveno AllowOverride None, takže .htaccess zcela ignoruje. | Poznámka: Typické pro sdílený webhosting a CMS (WordPress)."
      },
      {
        "id": "slide-www-7",
        "title": "3. VirtualHost a DocumentRoot (/etc/httpd/conf.d/)",
        "type": "code_walkthrough",
        "content": {
          "bullet_points": [
            "<strong>Více webů na 1 IP:</strong> Bloky <code>&lt;VirtualHost *:80&gt;</code> rozliší <code>ServerName</code> dle <code>Host:</code>.",
            "<strong>Pravidlo AlmaLinuxu:</strong> Mimo <code>/var/www/html</code> přidejte <code>&lt;Directory&gt;</code> a <code>restorecon -Rv</code>."
          ],
          "code": {
            "language": "apache",
            "highlight_lines": "1-3,4-7,8,9",
            "snippet": "<VirtualHost *:80>\n    ServerName intranet.skola.local\n    DocumentRoot \"/var/www/intranet\"\n    <Directory \"/var/www/intranet\">\n        AllowOverride All\n        Require all granted\n    </Directory>\n    ErrorLog  /var/log/httpd/intranet_error.log\n    CustomLog /var/log/httpd/intranet_access.log combined\n</VirtualHost>"
          }
        },
        "teacher_notes": "Čas: 7 min | Diagnostika: Web moodle.skola.local vrací 403 Forbidden, i když index.php existuje. Jaké 2 věci zkontrolujete jako první? | Vzorová odpověď: 1) Zda nechybí <Directory \"/var/www/moodle\"> s Require all granted, 2) SELinux kontext (ls -Z /var/www/moodle -> sudo restorecon -Rv /var/www) a oprávnění čtení pro uživatele apache. | Po úpravě otestujte syntaxi přes sudo httpd -t."
      },
      {
        "id": "slide-www-8",
        "title": "4. Nginx na AlmaLinuxu — model a nginx.conf",
        "type": "code_walkthrough",
        "content": {
          "bullet_points": [
            "<strong>Event-driven:</strong> 1 <code>master</code> + asynchronní <code>worker</code> procesy; nepodporuje <code>.htaccess</code>.",
            "<strong>AlmaLinux past:</strong> Výchozí <code>nginx.conf</code> obsahuje blok <code>default_server</code> na portu <code>:80</code>."
          ],
          "code": {
            "language": "nginx",
            "highlight_lines": "1,2,3,6,7",
            "snippet": "user nginx;\nworker_processes auto;\nevents { worker_connections 1024; }\nhttp {\n    include /etc/nginx/mime.types;\n    include /etc/nginx/conf.d/*.conf;\n    server { listen 80 default_server; root /usr/share/nginx/html; }\n}"
          }
        },
        "teacher_notes": "Čas: 6 min | Slovníček Apache -> Nginx: <VirtualHost> = server {}, DocumentRoot = root, .htaccess = nepodporuje se (vše centrálně v conf.d). | Instalace na AlmaLinuxu: sudo dnf install -y nginx && sudo nginx -t && sudo systemctl enable --now nginx."
      },
      {
        "id": "slide-www-9",
        "title": "4. Nginx — blok server {}, root a try_files",
        "type": "code_walkthrough",
        "content": {
          "bullet_points": [
            "<strong>Syntaxe:</strong> Soubory v <code>/etc/nginx/conf.d/*.conf</code>; každý příkaz končí středníkem <code>;</code>.",
            "<strong>Směrování:</strong> <code>try_files $uri $uri/ =404;</code> ověří soubor či složku, jinak vrátí <code>404</code>."
          ],
          "code": {
            "language": "nginx",
            "highlight_lines": "2,3,4,6,7",
            "snippet": "server {\n    listen 80;\n    server_name web.skola.local www.web.skola.local;\n    root /var/www/web;\n    index index.html index.htm;\n    location / { try_files $uri $uri/ =404; }\n    access_log /var/log/nginx/web_access.log;\n    error_log  /var/log/nginx/web_error.log;\n}"
          }
        },
        "teacher_notes": "Čas: 6 min | Úkol: Kterými dvěma příkazy bezpečně ověříte a bez výpadku spojení nasadíte změnu v konfiguraci Nginxu? | Vzorová odpověď: sudo nginx -t && sudo systemctl reload nginx (reload přenačte konfiguraci bez přerušení probíhajících stahování)."
      },
      {
        "id": "slide-www-10",
        "title": "5. Nginx jako Reverse Proxy a SELinux (502)",
        "type": "code_walkthrough",
        "content": {
          "bullet_points": [
            "<strong>Oddělení vrstev:</strong> Aplikace běží na <code>127.0.0.1:3000</code>; Nginx řeší HTTPS a <code>proxy_pass</code>.",
            "<strong>SELinux (502):</strong> Povolte <code>sudo setsebool -P httpd_can_network_connect 1</code>."
          ],
          "code": {
            "language": "nginx",
            "highlight_lines": "5,6,7,8",
            "snippet": "server {\n    listen 80;\n    server_name app.skola.local;\n    location / {\n        proxy_pass http://127.0.0.1:3000;\n        proxy_set_header Host              $host;\n        proxy_set_header X-Real-IP         $remote_addr;\n        proxy_set_header X-Forwarded-Proto $scheme;\n    }\n}"
          }
        },
        "teacher_notes": "Čas: 7 min | Doplnění konfigurace: Pro WebSockets a úplný řetězec proxy doplňte proxy_http_version 1.1; a proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;. | Ukázka do výuky: Nechte studenty nasimulovat 502 při vypnutém httpd_can_network_connect a ukázat záznam v /var/log/audit/audit.log nebo /var/log/nginx/error.log."
      },
      {
        "id": "slide-www-11",
        "title": "5. Caddy — Caddyfile a automatické HTTPS",
        "type": "code_walkthrough",
        "content": {
          "bullet_points": [
            "<strong>Auto-HTTPS (ACME):</strong> Veřejné doméně vydá certifikát a přesměruje <code>:80 → :443</code>.",
            "<strong>Školní lab (*.local):</strong> Pro neveřejnou doménu přidejte <code>tls internal</code> (lokální CA)."
          ],
          "code": {
            "language": "nginx",
            "highlight_lines": "1-3,5-8",
            "snippet": "web.skola.cz {\n    root * /var/www/web\n    file_server\n}\napp.skola.local {\n    tls internal\n    reverse_proxy 127.0.0.1:3000\n}"
          }
        },
        "teacher_notes": "Čas: 6 min | Podmínka ACME: Veřejný DNS záznam A/AAAA musí směřovat na veřejnou IP serveru a porty 80/443 musí být průchozí z internetu. | Srovnání: Co v Nginxu + Certbotu zabere ~25 řádků a cron, zapíšete v /etc/caddy/Caddyfile na 3 řádky (veřejná proxy: app.skola.cz { reverse_proxy 127.0.0.1:3000 }), včetně HTTP/2 a HTTP/3."
      },
      {
        "id": "slide-www-12",
        "title": "5. HTTPS (TLS 1.3) a certifikáty (Certbot)",
        "type": "code_walkthrough",
        "content": {
          "bullet_points": [
            "<strong>3 pilíře HTTPS (443/TCP):</strong> Důvěrnost, integrita a autentizace certifikátem X.509.",
            "<strong>Certbot:</strong> <code>sudo certbot --nginx -d web.skola.cz</code> (nebo <code>--apache</code>, obnova po 90 dnech)."
          ],
          "code": {
            "language": "nginx",
            "highlight_lines": "2,3,5,6,7",
            "snippet": "server {\n    listen 443 ssl;\n    http2 on;\n    server_name web.skola.cz;\n    ssl_certificate     /etc/letsencrypt/live/web.skola.cz/fullchain.pem;\n    ssl_certificate_key /etc/letsencrypt/live/web.skola.cz/privkey.pem;\n    ssl_protocols       TLSv1.2 TLSv1.3;\n    root /var/www/web;\n}"
          }
        },
        "teacher_notes": "Čas: 4 min | Tip: V Apache na AlmaLinuxu vyžaduje HTTPS doinstalaci modulu mod_ssl (sudo dnf install -y mod_ssl). | Častá chyba: Použití veřejného Certbotu na soukromé .local doméně — ACME ověření selže."
      },
      {
        "id": "slide-www-12b",
        "title": "5. Rychlá diagnostika chyb 403, 404 a 502",
        "type": "table",
        "content": {
          "bullet_points": [
            "<strong>První kroky:</strong> <code>curl -vI</code> (hlavičky a kód) + <code>tail -f /var/log/{httpd,nginx}/error*</code>."
          ],
          "table": {
            "headers": [
              "Stavový kód",
              "Nejčastější příčina na AlmaLinuxu",
              "Ověření a oprava"
            ],
            "rows": [
              [
                "403 Forbidden",
                "Chybí <Directory>, právo +x nebo SELinux kontext",
                "Require all granted, chmod +x, restorecon -Rv /var/www"
              ],
              [
                "404 Not Found",
                "Špatný DocumentRoot / root nebo chybí index",
                "Ověřit cestu na disku a try_files $uri $uri/ =404;"
              ],
              [
                "502 Bad Gateway",
                "Backend neběží nebo proxy blokuje SELinux",
                "Ověřit ss -tulpn; setsebool -P httpd_can_network_connect 1"
              ]
            ]
          }
        },
        "teacher_notes": "Čas: 3 min | Cvičení: Studenti určí podle kódu a výpisu error_log, zda jde o práva na disku a SELinux (403), překlep v cestě (404), nebo zastavenou aplikaci / vypnutý boolean httpd_can_network_connect (502)."
      },
      {
        "id": "slide-www-13",
        "title": "Shrnutí & Exit Ticket — který WWW server zvolíte?",
        "type": "theory",
        "content": {
          "bullet_points": [
            "<strong>Apache (httpd):</strong> Sdílený hosting, tradiční PHP/WordPress a nutnost <code>.htaccess</code>.",
            "<strong>Nginx:</strong> Vysoká zátěž, rychlá statika, reverse proxy a load balancing.",
            "<strong>Caddy:</strong> Moderní služby a Docker s bezúdržbovým automatickým HTTPS.",
            "<strong>Exit Ticket (3 min — volba + 2 důvody):</strong> 1) PHP web s <code>.htaccess</code> | 2) Zatížené Node API <code>:3000</code> | 3) Docker app s HTTPS za 2 min."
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
        "title": "1. Klient–server: Pořadí kroků v síti",
        "type": "theory",
        "content": {
          "bullet_points": [
            "Klient otevírá <code>80/TCP</code> (HTTP) nebo <code>443/TCP</code> (HTTPS).",
            "<strong>Pořadí:</strong> DNS / <code>/etc/hosts</code> → TCP → TLS → HTTP.",
            "Statické soubory čte server přímo z disku (<code>/var/www/</code>).",
            "Dynamické požadavky předává backendu (PHP-FPM, Node.js, Python)."
          ]
        },
        "teacher_notes": "Čas: 3 min | Otázka pro třídu: Na serveru neběží httpd, ale DNS záznam existuje — ve kterém kroku spojení selže? | Častá chyba: Studenti obviňují DNS, i když překlad proběhl správně. | Vzorová odpověď: DNS vrátí 192.168.10.50; selže až TCP handshake (server vrátí RST — Connection refused)."
      },
      {
        "id": "slide-www2-2",
        "title": "1. Cesta požadavku: Klient → DNS → Server",
        "type": "network_topology",
        "content": {
          "bullet_points": [],
          "mermaid_diagram": "sequenceDiagram\n    autonumber\n    participant K as Klient PC-01<br/>192.168.10.11\n    participant D as DNS / hosts<br/>překlad jména\n    participant S as AlmaLinux<br/>192.168.10.50\n    participant B as Disk / Backend<br/>/var/www · :3000\n    rect rgba(22, 116, 187, 0.08)\n        K->>D: Dotaz A: intranet.skola.local\n        D-->>K: IP adresa 192.168.10.50\n    end\n    rect rgba(15, 23, 42, 0.05)\n        K->>+S: TCP :443 + TLS 1.3 + HTTP GET / (Host: intranet.skola.local)\n        S->>+B: Čtení /var/www/intranet nebo proxy_pass\n        B-->>-S: HTML / JSON data\n        S-->>-K: HTTP/1.1 200 OK\n    end"
        },
        "teacher_notes": "Čas: 3 min | Otázka pro třídu: Který účastník diagramu vrací HTML a který jen překládá jméno na IP? | Častá chyba: Záměna role DNS (pouze překlad jména na IP) s HTTP serverem. | Vzorová odpověď: DNS vrátí pouze IP 192.168.10.50; veškerá HTTP komunikace pak probíhá napřímo mezi PC-01 a AlmaLinuxem."
      },
      {
        "id": "slide-www2-3",
        "title": "1. Anatomie HTTP/1.1 požadavku a odpovědi",
        "type": "code_walkthrough",
        "content": {
          "bullet_points": [
            "Hlavička <code>Host:</code> rozlišuje více domén na jedné IP."
          ],
          "code": {
            "language": "bash",
            "highlight_lines": "2,3,7,8",
            "snippet": "# Požadavek klienta (HTTP Request)\nGET /index.html HTTP/1.1\nHost: intranet.skola.local\nUser-Agent: Mozilla/5.0 (X11; Linux x86_64) Firefox/135.0\n\n# Odpověď serveru (HTTP Response)\nHTTP/1.1 200 OK\nServer: Apache/2.4 (AlmaLinux)\nContent-Type: text/html; charset=utf-8"
          }
        },
        "teacher_notes": "Čas: 4 min | Otázka pro třídu: Proč prohlížeč posílá Host: intranet.skola.local, když už navázal TCP spojení na IP 192.168.10.50? | Častá chyba: Studenti se domnívají, že IP adresa jednoznačně určuje jeden web. | Vzorová odpověď: Jeden server s jednou IP adresou hostuje více webů (Name-based VirtualHost) a rozlišuje je právě podle hlavičky Host:."
      },
      {
        "id": "slide-www2-4",
        "title": "1. Klíčové stavové kódy HTTP v labu",
        "type": "theory",
        "content": {
          "bullet_points": [
            "<code>200 OK</code> — požadavek úspěšně odbaven.",
            "<code>301 Moved</code> — trvalé přesměrování (HTTP → HTTPS).",
            "<code>403 Forbidden</code> — chybí práva průchodu nebo SELinux kontext.",
            "<code>404 Not Found</code> — chybný <code>DocumentRoot</code> nebo chybějící soubor.",
            "<code>502 Bad Gateway</code> — proxy nedosáhne na backend (proces / SELinux)."
          ]
        },
        "teacher_notes": "Čas: 3 min | Otázka pro třídu: Jaký je v labu rozdíl mezi příčinou chyby 403 a 404? | Častá chyba: Studenti při 403 hledají překlep v názvu souboru místo práv a SELinuxu. | Vzorová odpověď: 404 znamená neexistující cestu v DocumentRoot; 403 znamená, že cíl existuje, ale proces serveru k němu nemá oprávnění nebo SELinux kontext."
      },
      {
        "id": "slide-www2-5",
        "title": "2. WWW klienti: Prohlížeče a nástroje správce",
        "type": "theory",
        "content": {
          "bullet_points": [
            "<strong>Chrome / Chromium (~65 %)</strong> — jádro Blink, DevTools Network.",
            "<strong>Safari (~18 %)</strong> — jádro WebKit (macOS / iOS).",
            "<strong>Microsoft Edge (~5 %)</strong> — jádro Blink.",
            "<strong>Mozilla Firefox (~3 %)</strong> — jádro Gecko.",
            "<strong>CLI diagnostika:</strong> <code>curl -I</code> a hlavičky bez cache prohlížeče."
          ]
        },
        "teacher_notes": "Čas: 3 min | Otázka pro třídu: Proč v labu nestačí jen obnovit stránku přes F5 v prohlížeči? | Častá chyba: Prohlížeč vrátí starou verzi nebo přesměrování 301 z lokální cache. | Vzorová odpověď: DevTools → Network (Disable cache) nebo CLI curl -I ukáže skutečnou aktuální odpověď serveru bez mezipaměti."
      },
      {
        "id": "slide-www2-6",
        "title": "2. Diagnostika přes curl bez záznamu v DNS",
        "type": "terminal_output",
        "content": {
          "bullet_points": [
            "<code>curl -I -H</code> otestuje nový VirtualHost přímo proti IP."
          ],
          "terminal": {
            "command": "curl -I -H \"Host: moodle.skola.local\" http://192.168.10.50",
            "output": "HTTP/1.1 200 OK\nDate: Sun, 29 Nov 2026 20:10:12 GMT\nServer: Apache/2.4.62 (AlmaLinux)\nContent-Type: text/html; charset=UTF-8"
          }
        },
        "teacher_notes": "Čas: 3 min | Otázka pro třídu: Jak z terminálu otestuješ nový VirtualHost moodle.skola.local dřív, než správce vytvoří DNS záznam? | Častá chyba: Studenti mění globální DNS místo lokálního přepínače curl -H. | Vzorová odpověď: Příkazem curl -I -H \"Host: moodle.skola.local\" http://192.168.10.50 (nebo dočasným záznamem v /etc/hosts)."
      },
      {
        "id": "slide-www2-7",
        "title": "2. WWW servery: Architektura, podíly a uplatnění",
        "type": "table",
        "content": {
          "bullet_points": [],
          "table": {
            "headers": [
              "WWW server",
              "Podíl",
              "Architektura",
              "Typické uplatnění v praxi"
            ],
            "rows": [
              [
                "Nginx",
                "~34 %",
                "Event-driven (C10K)",
                "Vysoká zátěž, statika, reverse proxy, kontejnery"
              ],
              [
                "Apache (httpd)",
                "~29 %",
                "Modulární (MPM)",
                "Sdílený hosting, WordPress, .htaccess"
              ],
              [
                "Cloudflare",
                "~23 %",
                "Edge proxy / CDN",
                "WAF, DDoS ochrana a kešování před serverem"
              ],
              [
                "LiteSpeed",
                "~13 %",
                "Event-driven",
                "Hosting s HTTP/3 a čtením .htaccess"
              ],
              [
                "Microsoft IIS",
                "~5 %",
                "Windows Server",
                "Intranety, ASP.NET, Active Directory SSO"
              ],
              [
                "Caddy",
                "< 1 %",
                "Go (ACME)",
                "Docker a interní appky s auto HTTPS"
              ]
            ]
          }
        },
        "teacher_notes": "Čas: 5 min | Otázka pro třídu: Proč má smysl nasadit před starší PHP web na Apache ještě Nginx nebo Cloudflare? | Častá chyba: Studenti se diví, že součet podílů W3Techs přesahuje 100 %. | Vzorová odpověď: Řada webů kombinuje Edge/reverse proxy (rychlé odbavení statiky, TLS a DDoS ochrana) před aplikačním Apachem."
      },
      {
        "id": "slide-www2-8",
        "title": "3. Apache (httpd) na AlmaLinuxu: Cesty a služba",
        "type": "theory",
        "content": {
          "bullet_points": [
            "Balíček i služba: <code>httpd</code> (na Debianu/Ubuntu <code>apache2</code>).",
            "Hlavní konfigurace: <code>/etc/httpd/conf/httpd.conf</code>.",
            "Virtuální hostitelé: <code>/etc/httpd/conf.d/*.conf</code>.",
            "Logy chyb a přístupů: <code>/var/log/httpd/</code>."
          ]
        },
        "teacher_notes": "Čas: 3 min | Otázka pro třídu: Kde na AlmaLinuxu hledat příčinu chyby, když httpd nejde spustit? | Častá chyba: Studenti hledají /etc/apache2/ nebo /var/log/apache2/. | Vzorová odpověď: Na AlmaLinuxu (RHEL) leží konfigurace v /etc/httpd/ a záznamy v /var/log/httpd/error_log či journalctl -u httpd."
      },
      {
        "id": "slide-www2-9",
        "title": "3. Instalace httpd a otevření firewalld",
        "type": "terminal_output",
        "content": {
          "bullet_points": [
            "Po <code>--permanent</code> je vždy nutné <code>firewall-cmd --reload</code>."
          ],
          "terminal": {
            "command": "sudo dnf install -y httpd && sudo systemctl enable --now httpd",
            "output": "$ sudo firewall-cmd --permanent --add-service={http,https} && sudo firewall-cmd --reload\nsuccess\n$ sudo httpd -t\nSyntax OK"
          }
        },
        "teacher_notes": "Čas: 4 min | Otázka pro třídu: systemctl status httpd hlásí active a curl localhost funguje, ale z jiného PC v učebně vyprší čas. Kde je chyba? | Častá chyba: Zapomenutý firewall-cmd --reload po --permanent. | Vzorová odpověď: Firewalld na AlmaLinuxu blokuje příchozí porty 80/443, dokud nejsou povoleny a pravidla znovunačtena."
      },
      {
        "id": "slide-www2-10",
        "title": "3. Past na AlmaLinuxu: 403 a SELinux",
        "type": "terminal_output",
        "content": {
          "bullet_points": [
            "Weby patří do <code>/var/www/</code> — nikdy nepoužívej <code>mv</code> z <code>/home</code>.",
            "Účet <code>apache</code> potřebuje právo průchodu <code>+x</code> na celé cestě."
          ],
          "terminal": {
            "command": "ls -Zd /var/www/intranet && sudo restorecon -Rv /var/www/intranet",
            "output": "unconfined_u:object_r:user_home_t:s0 /var/www/intranet\nRelabeled /var/www/intranet from ...:user_home_t:s0 to ...:httpd_sys_content_t:s0"
          }
        },
        "teacher_notes": "Čas: 5 min | Otázka pro třídu: Nastavil jsi chmod 755 na složce přesunuté z /home/student/web, přesto Apache vrací 403. Jaký je rozdíl mezi cp a mv z hlediska SELinuxu? | Častá chyba: Studenti vypínají SELinux přes setenforce 0 místo opravy kontextu. | Vzorová odpověď: mv přenese původní kontext user_home_t ze zdrojové složky; diagnostika přes ls -Z a oprava přes restorecon -Rv /var/www/ (obnoví httpd_sys_content_t)."
      },
      {
        "id": "slide-www2-11",
        "title": "3. Pravidla httpd.conf a /etc/httpd/conf.d/",
        "type": "theory",
        "content": {
          "bullet_points": [
            "Vlastní weby patří do <code>conf.d/*.conf</code>, ne do <code>httpd.conf</code>.",
            "<code>Options -Indexes</code> zakáže veřejný výpis obsahu složky.",
            "Výchozí <code>AllowOverride None</code> ignoruje soubory <code>.htaccess</code>.",
            "<code>Require all granted</code> povolí přístup všem klientům."
          ]
        },
        "teacher_notes": "Čas: 3 min | Otázka pro třídu: Co uvidí návštěvník na adrese /zalohy/, když chybí index.html a v <Directory> je Options +Indexes? | Častá chyba: Studenti upravují hlavní httpd.conf a pak se v něm nevyznají. | Vzorová odpověď: Apache vygeneruje veřejný seznam všech souborů ve složce /zalohy/ — bezpečnostní riziko úniku citlivých dat."
      },
      {
        "id": "slide-www2-12",
        "title": "3. Anatomie /etc/httpd/conf/httpd.conf",
        "type": "code_walkthrough",
        "content": {
          "bullet_points": [],
          "code": {
            "language": "apache",
            "highlight_lines": "1,2,5,7-9,12",
            "snippet": "ServerRoot \"/etc/httpd\"               # Kořenová složka konfigurace\nListen 80                             # Naslouchací TCP port\nUser apache\nGroup apache\nDocumentRoot \"/var/www/html\"          # Výchozí kořen webu\n<Directory \"/var/www/html\">\n    Options -Indexes +FollowSymLinks  # Zákaz výpisu složky\n    AllowOverride None                # Ignoruje .htaccess\n    Require all granted               # Povolí přístup klientům\n</Directory>\nDirectoryIndex index.html index.php   # Výchozí soubory\nIncludeOptional conf.d/*.conf         # Načte weby v conf.d/"
          }
        },
        "teacher_notes": "Čas: 4 min | Otázka pro třídu: Proč je v hlavní konfiguraci výhodnější výchozí AllowOverride None? | Častá chyba: Povolení AllowOverride All globálně pro celý /var/www/. | Vzorová odpověď: Apache pak při každém požadavku nehledá .htaccess v adresářovém stromu, což zvyšuje výkon i bezpečnost."
      },
      {
        "id": "slide-www2-13",
        "title": "3. Soubor .htaccess: Flexibilita vs. výkon",
        "type": "theory",
        "content": {
          "bullet_points": [
            "Mění pravidla v adresáři <strong>bez reloadu</strong> služby <code>httpd</code>.",
            "Vyžaduje <code>AllowOverride All</code> v konfiguraci <code>&lt;Directory&gt;</code>.",
            "<strong>Výkonnostní daň:</strong> Apache hledá <code>.htaccess</code> při každém požadavku.",
            "Na vlastním serveru dávej pravidla přímo do <code>conf.d/*.conf</code>."
          ]
        },
        "teacher_notes": "Čas: 3 min | Otázka pro třídu: Vložil jsi do .htaccess schválně chybný řádek Nesmysl123, ale web normálně běží (200 OK). Proč? | Častá chyba: Studenti ladí regulární výraz v RewriteRule, i když soubor Apache vůbec nečte. | Vzorová odpověď: V nadřazené konfiguraci je AllowOverride None, takže Apache .htaccess zcela ignoruje."
      },
      {
        "id": "slide-www2-14",
        "title": "3. Ukázka .htaccess: Přesměrování a omezení",
        "type": "code_walkthrough",
        "content": {
          "bullet_points": [],
          "code": {
            "language": "apache",
            "highlight_lines": "1,3-5,7,9-11",
            "snippet": "Options -Indexes\n# Přesměrování HTTP -> HTTPS (mod_rewrite)\nRewriteEngine On\nRewriteCond %{HTTPS} !=on\nRewriteRule ^ https://%{HTTP_HOST}%{REQUEST_URI} [L,R=301]\n# Vlastní chybová stránka 404\nErrorDocument 404 /chyby/404.html\n# Omezení přístupu do /admin na školní podsíť\n<RequireAll>\n    Require ip 192.168.10.0/24\n</RequireAll>"
          }
        },
        "teacher_notes": "Čas: 3 min | Otázka pro třídu: Co dělá příznak [L,R=301] u RewriteRule a kdy použít R=302? | Častá chyba: Nasazení R=301 při testování — prohlížeč si přesměrování trvale nakešuje. | Vzorová odpověď: L ukončí zpracování dalších pravidel, R=301 vrátí trvalé přesměrování (pro testování je bezpečnější dočasné R=302)."
      },
      {
        "id": "slide-www2-15",
        "title": "3. VirtualHost: Více webů na jedné IP",
        "type": "network_topology",
        "content": {
          "bullet_points": [
            "Domény na jedné IP rozlišuje <code>ServerName</code> (hlavička <code>Host:</code>); 1. vhost = fallback pro IP."
          ],
          "mermaid_diagram": "flowchart LR\n    IP[\"AlmaLinux httpd<br/>192.168.10.50:80\"]:::edge\n    IP -->|\"Host: intranet.skola.local\"| V1[\"intranet.skola.local<br/>/var/www/intranet\"]:::primary\n    IP -->|\"Host: moodle.skola.local\"| V2[\"moodle.skola.local<br/>/var/www/moodle\"]:::secondary\n    IP -.->|\"Neznámá doména / IP\"| FB[\"1. načtený VirtualHost<br/>(výchozí fallback)\"]:::warn\n    classDef edge fill:#0f172a,stroke:#0f172a,color:#ffffff,font-weight:bold\n    classDef primary fill:#1674bb,stroke:#0e4c80,color:#ffffff,font-weight:bold\n    classDef secondary fill:#ebf4fc,stroke:#1674bb,color:#0f172a,font-weight:bold\n    classDef warn fill:#fef3c7,stroke:#d97706,color:#78350f,font-weight:bold"
        },
        "teacher_notes": "Čas: 3 min | Otázka pro třídu: Klient zadá přímo http://192.168.10.50 místo domény. Který ze dvou webů Apache vrátí? | Častá chyba: Studenti očekávají chybu 404. | Vzorová odpověď: Apache vrátí první definovaný VirtualHost v abecedním pořadí souborů (intranet.skola.local), protože slouží jako výchozí fallback."
      },
      {
        "id": "slide-www2-16",
        "title": "3. /etc/httpd/conf.d/skola-vhosts.conf",
        "type": "code_walkthrough",
        "content": {
          "bullet_points": [],
          "code": {
            "language": "apache",
            "highlight_lines": "2,3,5-6,12,13",
            "snippet": "<VirtualHost *:80>\n    ServerName intranet.skola.local\n    DocumentRoot /var/www/intranet\n    <Directory \"/var/www/intranet\">\n        AllowOverride All\n        Require all granted\n    </Directory>\n    ErrorLog  /var/log/httpd/intranet_error.log\n    CustomLog /var/log/httpd/intranet_access.log combined\n</VirtualHost>\n<VirtualHost *:80>\n    ServerName moodle.skola.local\n    DocumentRoot /var/www/moodle\n</VirtualHost>"
          }
        },
        "teacher_notes": "Čas: 4 min | Otázka pro třídu: Proč má intranet.skola.local vlastní blok <Directory> s AllowOverride All, zatímco moodle ho na ukázce nemá? | Častá chyba: Opomenutí oprávnění u nového DocumentRoot mimo /var/www/html. | Vzorová odpověď: Každý adresář mimo výchozí /var/www/html by měl mít explicitně definovaná pravidla Options, AllowOverride a Require."
      },
      {
        "id": "slide-www2-17",
        "title": "4. Nginx: Event-driven model a cesty",
        "type": "theory",
        "content": {
          "bullet_points": [
            "Model <code>1 master + N worker</code> (tisíce spojení s nízkou RAM).",
            "Hlavní soubor: <code>/etc/nginx/nginx.conf</code> (obsahuje výchozí <code>server {}</code>).",
            "Virtuální weby: <code>/etc/nginx/conf.d/*.conf</code>.",
            "<strong>Bez .htaccess:</strong> Veškerá pravidla leží centrálně v konfiguraci."
          ]
        },
        "teacher_notes": "Čas: 3 min | Otázka pro třídu: Proč tvůrci Nginxu záměrně vynechali podporu .htaccess? | Častá chyba: Konflikt s výchozím blokem server {} v /etc/nginx/nginx.conf na AlmaLinuxu. | Vzorová odpověď: Bez .htaccess nemusí worker při každém požadavku prohledávat disk, což dramaticky zrychluje odezvu a zvyšuje propustnost."
      },
      {
        "id": "slide-www2-18",
        "title": "4. Instalace Nginx a bezpečný reload",
        "type": "terminal_output",
        "content": {
          "bullet_points": [
            "Před <code>reload</code> vždy ověř syntaxi příkazem <code>nginx -t</code>."
          ],
          "terminal": {
            "command": "sudo dnf install -y nginx && sudo systemctl enable --now nginx",
            "output": "$ sudo nginx -t && sudo systemctl reload nginx\nnginx: the configuration file /etc/nginx/nginx.conf syntax is ok\nnginx: configuration file /etc/nginx/nginx.conf test is successful"
          }
        },
        "teacher_notes": "Čas: 3 min | Otázka pro třídu: Co udělá systemctl reload nginx, pokud zapomeneš středník ; na konci řádku root /var/www/web? | Častá chyba: Použití restart místo reload + nginx -t. | Vzorová odpověď: reload odmítne neplatnou konfiguraci a ponechá běžet starou verzi bez výpadku webu; restart by službu shodil."
      },
      {
        "id": "slide-www2-19",
        "title": "4. Nginx vs. Apache: Překlad direktiv",
        "type": "theory",
        "content": {
          "bullet_points": [
            "<code>&lt;VirtualHost&gt;</code> → <code>server {}</code>",
            "<code>DocumentRoot</code> → <code>root</code>",
            "<code>ServerName</code> → <code>server_name</code>",
            "<code>try_files $uri $uri/ =404;</code> — soubor → složka → <code>404</code>."
          ]
        },
        "teacher_notes": "Čas: 3 min | Otázka pro třídu: Jakým směrem vyhodnocuje Nginx direktivu try_files $uri $uri/ /index.html? | Častá chyba: Zapomenutý středník na konci řádku nebo chybějící =404 fallback. | Vzorová odpověď: Nejprve hledá přesný soubor ($uri), pak složku ($uri/), nakonec vrátí 404 (u SPA přesměruje na /index.html)."
      },
      {
        "id": "slide-www2-20",
        "title": "4. /etc/nginx/conf.d/web.skola.local.conf",
        "type": "code_walkthrough",
        "content": {
          "bullet_points": [],
          "code": {
            "language": "nginx",
            "highlight_lines": "2,3,4,8",
            "snippet": "server {\n    listen 80;                        # IPv6: listen [::]:80;\n    server_name web.skola.local www.web.skola.local;\n    root /var/www/web;                # Obdoba DocumentRoot\n    index index.html index.htm;\n\n    location / {\n        try_files $uri $uri/ =404;    # Soubor -> složka -> 404\n    }\n\n    access_log /var/log/nginx/web_access.log;\n    error_log  /var/log/nginx/web_error.log;\n}"
          }
        },
        "teacher_notes": "Čas: 4 min | Otázka pro třídu: K čemu slouží řádky access_log a error_log uvnitř bloku server {}? | Častá chyba: Hledání logů konkrétního webu jen v globálním /var/log/nginx/error.log. | Vzorová odpověď: Oddělí záznamy každého virtuálního webu do vlastních souborů pro snazší diagnostiku."
      },
      {
        "id": "slide-www2-21",
        "title": "5. Architektura Reverse Proxy",
        "type": "network_topology",
        "content": {
          "bullet_points": [
            "Aplikace naslouchá jen na <code>127.0.0.1:3000</code>; Nginx řeší HTTPS, statiku i <code>upstream</code>."
          ],
          "mermaid_diagram": "flowchart LR\n    K[\"Klient / Prohlížeč<br/>Školní LAN / Internet\"]:::client\n    subgraph SRV[\"AlmaLinux Server (firewalld + SELinux)\"]\n        direction LR\n        N[\"Nginx Reverse Proxy<br/>0.0.0.0:443 · TLS 1.3\"]:::proxy\n        A[\"Node / Python App<br/>127.0.0.1:3000 (bez root)\"]:::app\n        S[\"Statické soubory<br/>/var/www/assets\"]:::disk\n        N -->|\"proxy_pass HTTP\"| A\n        N -->|\"přímo z disku\"| S\n    end\n    K -->|\"HTTPS :443\"| N\n    classDef client fill:#ebf4fc,stroke:#1674bb,color:#0f172a,font-weight:bold\n    classDef proxy fill:#1674bb,stroke:#0e4c80,color:#ffffff,font-weight:bold\n    classDef app fill:#0f172a,stroke:#334155,color:#ffffff,font-weight:bold\n    classDef disk fill:#ecfdf5,stroke:#059669,color:#065f46,font-weight:bold"
        },
        "teacher_notes": "Čas: 4 min | Otázka pro třídu: V ss -tulpn běží Node na 127.0.0.1:3000 a Nginx na 0.0.0.0:443. Proč je to bezpečnější než Node přímo na :443? | Častá chyba: Aplikace běží pod rootem, aby mohla otevřít port < 1024. | Vzorová odpověď: Node běží bez root práv jen lokálně, TLS terminaci a omezení rychlosti/velikosti požadavků řeší odolný Nginx na hranici."
      },
      {
        "id": "slide-www2-22",
        "title": "5. Proxy hlavičky a SELinux (502 Bad Gateway)",
        "type": "terminal_output",
        "content": {
          "bullet_points": [
            "Bez <code>Host</code> a <code>X-Real-IP</code> vidí backend jen <code>127.0.0.1</code>.",
            "AlmaLinux vyžaduje povolení odchozího spojení v SELinuxu."
          ],
          "terminal": {
            "command": "getsebool httpd_can_network_connect && sudo setsebool -P httpd_can_network_connect 1",
            "output": "httpd_can_network_connect --> off"
          }
        },
        "teacher_notes": "Čas: 4 min | Otázka pro třídu: curl http://127.0.0.1:3000 na serveru funguje, ale prohlížeč přes Nginx vrací 502 Bad Gateway. Které 2 příkazy spustíš? | Častá chyba: Studenti hledají chybu v aplikaci místo SELinuxu a error_log. | Vzorová odpověď: 1) tail /var/log/nginx/error.log (Permission denied), 2) getsebool httpd_can_network_connect -> zapnout přes sudo setsebool -P httpd_can_network_connect 1."
      },
      {
        "id": "slide-www2-23",
        "title": "5. /etc/nginx/conf.d/app-proxy.conf",
        "type": "code_walkthrough",
        "content": {
          "bullet_points": [],
          "code": {
            "language": "nginx",
            "highlight_lines": "6-11",
            "snippet": "server {\n    listen 80;\n    server_name app.skola.local;\n\n    location / {\n        proxy_pass http://127.0.0.1:3000;\n        proxy_http_version 1.1;\n        proxy_set_header Host              $host;\n        proxy_set_header X-Real-IP         $remote_addr;\n        proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;\n        proxy_set_header X-Forwarded-Proto $scheme;\n    }\n}"
          }
        },
        "teacher_notes": "Čas: 4 min | Otázka pro třídu: Proč předáváme hlavičku X-Forwarded-Proto $scheme? | Častá chyba: Aplikace za TLS proxy generuje odkazy s http:// místo https://. | Vzorová odpověď: Backend sám komunikuje s proxy jen přes HTTP, proto potřebuje vědět, zda klient původně přišel po HTTPS."
      },
      {
        "id": "slide-www2-24",
        "title": "6. HTTPS (TLS 1.3), X.509 a Let's Encrypt",
        "type": "network_topology",
        "content": {
          "bullet_points": [
            "<strong>3 pilíře (:443):</strong> důvěrnost, integrita a autentizace serveru certifikátem <code>X.509</code> (Let's Encrypt / ACME = 90 dní zdarma)."
          ],
          "mermaid_diagram": "flowchart LR\n    C[\"1. Klient<br/>ClientHello\"]:::client -->|\"TLS 1.3 :443\"| S[\"2. WWW Server<br/>Certifikát X.509 + klíč\"]:::server\n    S -->|\"3. Ověření důvěry\"| CA[\"Důvěryhodná CA<br/>Let's Encrypt · ACME\"]:::ca\n    S -->|\"4. Šifrovaný tunel\"| OK[\"HTTPS 200 OK<br/>důvěrnost · integrita · identita\"]:::ok\n    classDef client fill:#ebf4fc,stroke:#1674bb,color:#0f172a,font-weight:bold\n    classDef server fill:#0f172a,stroke:#0f172a,color:#ffffff,font-weight:bold\n    classDef ca fill:#fef3c7,stroke:#d97706,color:#78350f,font-weight:bold\n    classDef ok fill:#059669,stroke:#047857,color:#ffffff,font-weight:bold"
        },
        "teacher_notes": "Čas: 4 min | Otázka pro třídu: Jaké 3 bezpečnostní vlastnosti zaručuje TLS oproti čistému HTTP? | Častá chyba: Záměna šifrování za ověření identity — self-signed certifikát šifruje, ale nedokazuje totožnost důvěryhodně. | Vzorová odpověď: Důvěrnost (šifrování), integritu dat (MAC/AEAD) a autentizaci serveru certifikátem od CA."
      },
      {
        "id": "slide-www2-25",
        "title": "6. Nasazení TLS přes Certbot",
        "type": "terminal_output",
        "content": {
          "bullet_points": [
            "Na neveřejné doméně <code>*.skola.local</code> ověření ACME selže."
          ],
          "terminal": {
            "command": "sudo certbot --nginx -d web.skola.cz && curl -I https://web.skola.cz",
            "output": "Successfully received certificate.\nDeploying certificate to /etc/nginx/conf.d/web.skola.cz.conf\nHTTP/2 200\nstrict-transport-security: max-age=31536000"
          }
        },
        "teacher_notes": "Čas: 4 min | Otázka pro třídu: Zkusíš ve školní učebně vystavit Let's Encrypt certifikát pro intranet.skola.local. Proč ACME selže? | Častá chyba: Studenti se snaží použít veřejnou CA pro soukromou školní doménu. | Vzorová odpověď: Doména .local není veřejná a servery Let's Encrypt se nedokážou připojit do školní LAN pro ověření vlastnictví — v labu použijeme interní CA nebo self-signed."
      },
      {
        "id": "slide-www2-26",
        "title": "6. Caddy: Caddyfile a automatické HTTPS",
        "type": "code_walkthrough",
        "content": {
          "bullet_points": [
            "Go server: auto ACME HTTPS, <code>80→443</code> i HTTP/3 v základu.",
            "Pro školní <code>*.skola.local</code> za NATem stačí <code>tls internal</code>."
          ],
          "code": {
            "language": "nginx",
            "highlight_lines": "2-4,6-7",
            "snippet": "# /etc/caddy/Caddyfile\nweb.skola.cz {                    # Statický web s auto HTTPS\n    root * /var/www/web\n    file_server\n}\napp.skola.cz {                    # Reverse proxy (v labu přidej: tls internal)\n    reverse_proxy 127.0.0.1:3000\n}"
          }
        },
        "teacher_notes": "Čas: 4 min | Otázka pro třídu: Caddy zvládne HTTPS proxy na 3 řádcích místo ~25 řádků v Nginxu + Certbotu. Kdy přesto zvolíš Nginx? | Častá chyba: Zapomenuté tls internal na neveřejné doméně v labu. | Vzorová odpověď: Nginx vítězí při extrémním ladění výkonu, pokročilém kešování/rate-limitingu, velkých enterprise týmech a starších ekosystémech."
      },
      {
        "id": "slide-www2-27",
        "title": "7. Rozhodovací matice: Apache vs. Nginx vs. Caddy",
        "type": "table",
        "content": {
          "bullet_points": [],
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
                "Podpora .htaccess, bohaté moduly",
                "Vyšší RAM při tisícovkách spojení"
              ],
              [
                "Nginx",
                "Produkční proxy, statika, zátěž",
                "Event-driven výkon, load balancing",
                "Žádný .htaccess, ruční Certbot"
              ],
              [
                "Caddy",
                "Kontejnery, microservices, lab",
                "Auto HTTPS (ACME / tls internal)",
                "Menší rozšíření v enterprise"
              ]
            ]
          }
        },
        "teacher_notes": "Čas: 3 min | Otázka pro třídu: Který řádek tabulky rozhoduje při nasazení starší PHP aplikace od externího dodavatele? | Častá chyba: Záměna univerzálního výkonu za kompatibilitu s .htaccess. | Vzorová odpověď: Pokud aplikace spoléhá na přepis pravidel v .htaccess, nejjednodušší a nejbezpečnější volbou je Apache (httpd)."
      },
      {
        "id": "slide-www2-28",
        "title": "7. Skupinový úkol: Vyber a obhaj server (5 min)",
        "type": "theory",
        "content": {
          "bullet_points": [
            "Vyber a obhaj vhodný WWW server pro 3 scénáře:",
            "<strong>(A)</strong> Školní WordPress vyžadující <code>.htaccess</code>",
            "<strong>(B)</strong> Zátěžové Node.js API v kontejneru",
            "<strong>(C)</strong> Interní aplikace v labu s HTTPS bez Certbotu"
          ]
        },
        "teacher_notes": "Čas: 5 min | Otázka pro třídu: Obhajoba 3 scénářů (A, B, C). | Častá chyba: Odpověď „Nginx je vždy nejlepší“. | Vzorová odpověď: (A) Apache kvůli .htaccess; (B) Nginx pro vysokou zátěž a ladění proxy; (C) Caddy s tls internal pro minimální údržbu."
      }
    ]
  }
};
