import { StudyDocument } from '../../core/types/document';

export const SAMPLE_DOCUMENTS: Record<string, StudyDocument> = {
  os_processes: {
    id: 'doc-os-processes',
    title: 'Správa procesů, hierarchie a volání fork() v Linuxu',
    subtitle: 'Komplexní studijní materiál pro předmět Operační systémy (OS)',
    subject: 'Operační systémy a počítačové sítě',
    author: 'Mgr. Filip Hanel',
    school: 'Střední průmyslová škola elektrotechnická (SPŠE)',
    targetClass: '3. a 4. ročník SPŠE',
    date: '2026',
    tags: ['POSIX', 'Linux Kernel', 'fork()', 'PID', 'Copy-On-Write', 'Procesy'],
    summary:
      'Tento studijní přehled podrobně vysvětluje životní cyklus procesu v operačních systémech POSIX/Linux, adresní prostor, mechaniku systémového volání fork(), duplikaci deskriptorů a techniku Copy-On-Write (COW).',
    learning_objectives: [
      'Student odliší program na disku od běžícího procesu v RAM a doloží to na dvou instancích téhož programu s různým PID.',
      'Student zakreslí strom procesů (PID/PPID) k úryvku kódu se dvěma voláními fork() a zdůvodní počet vzniklých procesů.',
      'Student implementuje v jazyce C bezpečné větvení pomocí fork() s ošetřením chyby (-1) a čekáním na potomka přes waitpid().',
      'Student diagnostikuje v terminálu Linuxu zombie a sirotčí procesy (ps -eo pid,ppid,stat,comm, pstree) a navrhne odstranění jejich příčiny.'
    ],
    sections: [
      {
        id: 'sec-1',
        title: '1. Teoretický základ: Co je proces a Process Control Block',
        level: 1,
        content:
          'Proces je základní jednotkou alokace systémových prostředků a plánování v operačním systému. Na rozdíl od pasivního programu (binárního souboru uloženého na disku) je proces aktivní entitou s vlastním virtuálním adresním prostorem, čítačem instrukcí (PC), registry CPU a tabulkou otevřených souborů.',
        bullet_points: [
          '<strong>PID (Process Identifier):</strong> Unikátní kladné celé číslo jednoznačně identifikující proces v systému.',
          '<strong>PPID (Parent Process ID):</strong> Identifikátor rodičovského procesu, který daný proces vytvořil.',
          '<strong>Stavy procesu:</strong> Running (R), Sleeping/Interruptible (S), Uninterruptible Sleep (D), Zombie (Z), Stopped (T).'
        ],
        callout: {
          type: 'exam',
          title: 'Otázka k maturitní zkoušce z OS',
          content:
            'Rozdíl mezi procesem a vláknem (thread): Proces má vlastní oddělený virtuální adresní prostor (paměťovou izolaci). Vlákna jednoho procesu sdílejí stejný adresní prostor a globální proměnné, což zrychluje komunikaci, ale vyžaduje synchronizaci (Mutex).'
        },
        table: {
          headers: ['Vlastnost', 'Proces (Process)', 'Vlákno (POSIX Thread)'],
          rows: [
            ['Adresní prostor', 'Izolovaný (vlastní stránkovací tabulka)', 'Sdílený v rámci procesu'],
            ['Režie na přepnutí kontextu', 'Vysoká (změna MMU CR3 registru)', 'Nízká (pouze registry CPU a zásobník)'],
            ['Selhání paměti (Segfault)', 'Zhavaruje pouze daný proces', 'Zhavaruje celý mateřský proces'],
            ['Komunikace (IPC)', 'Potřebuje roury, sokety, sdílenou paměť', 'Přímo přes globální paměťové proměnné']
          ]
        }
      },
      {
        id: 'sec-2',
        title: '2. Systémové volání fork() a mechanika Copy-On-Write',
        level: 1,
        content:
          'V POSIXových systémech vzniká nový proces výhradně klonováním existujícího procesu pomocí systémového volání `fork()`. Jádro Linuxu duplikuje stav rodiče do potomka. Návratová hodnota volání `fork()` je klíčem k rozlišení běhu.',
        bullet_points: [
          '<code>pid == 0</code>: Kód vykonává nový <strong>potomek (child)</strong>.',
          '<code>pid > 0</code>: Kód vykonává původní <strong>rodič (parent)</strong>, hodnota je PID potomka.',
          '<code>pid == -1</code>: Došlo k chybě (např. vyčerpán limit procesů <code>EAGAIN</code>).'
        ],
        code: {
          language: 'c',
          highlight_lines: '8,10,14',
          snippet: `#include <stdio.h>
#include <stdlib.h>
#include <unistd.h>
#include <sys/types.h>
#include <sys/wait.h>

int main(void) {
    printf("[RODIČ] Zahajuji proces PID: %d\\n", getpid());
    
    pid_t pid = fork();
    
    if (pid < 0) {
        perror("Chyba při volání fork()");
        return EXIT_FAILURE;
    } else if (pid == 0) {
        // Zde běží výhradně potomek
        printf("[POTOMEK] Jsem nová větev! Můj PID: %d, Rodič PPID: %d\\n", getpid(), getppid());
        exit(0);
    } else {
        // Zde pokračuje rodič
        printf("[RODIČ] Vytvořil jsem potomka s PID: %d, čekám na jeho ukončení...\\n", pid);
        wait(NULL); // Zabraňuje vzniku Zombie procesu!
        printf("[RODIČ] Potomek dokončen. Konec programu.\\n");
    }
    return EXIT_SUCCESS;
}`
        },
        callout: {
          type: 'warning',
          title: 'Pozor na Zombie procesy!',
          content:
            'Pokud potomek skončí a rodič nezavolá `wait()` nebo `waitpid()`, záznam potomka zůstane v tabulce procesů ve stavu Zombie (Z). Pokud zemře rodič dříve, sirotka (orphan) adoptuje proces `systemd` (PID 1).'
        },
        chart: {
          type: 'comparison',
          title: 'Časová režie vytvoření procesu vs. vlákna v Linuxu',
          description: 'Srovnání mikrosekund potřebných na vytvoření nové jednotky provádění na moderním x86-64 CPU.',
          xAxisLabel: 'Čas v mikrosekundách (µs)',
          data: [
            { label: 'fork() bez COW (plná kopie paměti 64MB)', value: 1850, color: '#f87171', unit: 'µs' },
            { label: 'fork() s Copy-On-Write (standard Linux)', value: 85, color: '#fbbf24', unit: 'µs' },
            { label: 'pthread_create() (vlákno v C)', value: 12, color: '#34d399', unit: 'µs' },
            { label: 'vfork() + execve()', value: 38, color: '#38bdf8', unit: 'µs' }
          ]
        }
      },
      {
        id: 'sec-3',
        title: '3. Vizualizace hierarchie procesů a stavového automatu',
        level: 1,
        content:
          'Procesy v Linuxu tvoří striktní stromovou hierarchii (Tree structure) s kořenem `systemd` (PID 1). Níže je znázorněn stavový automat přechodu mezi stavy procesu v jádře.',
        mermaid_diagram: `stateDiagram-v2
    [*] --> New: fork() alokace PCB
    New --> Ready: Zařazení do plánovací fronty (Runqueue)
    Ready --> Running: Scheduler vybere proces (Context Switch)
    Running --> Ready: Vypršel časový kvant (Preemption)
    Running --> Blocked: Čekání na I/O, signál, sleep()
    Blocked --> Ready: I/O dokončeno / signál doručen
    Running --> Terminated: exit() / SIGKILL / return 0
    Terminated --> [*]: Rodič zavolal wait() (Uvolnění PCB)`
      },
      {
        id: 'sec-4',
        title: '4. Praktická diagnostika a správa v Linux CLI',
        level: 1,
        content:
          'Správce systémů na SPŠE musí ovládat klíčové příkazy pro monitorování a ukončování procesů.',
        terminal: {
          command: 'ps -eo pid,ppid,user,stat,comm --forest | head -n 12',
          output: `  PID  PPID USER     STAT COMMAND
    1     0 root     Ss   systemd
  512     1 root     Ss   ├─systemd-journal
  820     1 root     Ss   ├─sshd
 1420   820 student  Ss   │ └─bash
 2150  1420 student  S+   │   └─my_server
 2151  2150 student  S+   │     ├─worker_child1
 2152  2150 student  S+   │     └─worker_child2
  940     1 root     Ss   └─cron`
        },
        callout: {
          type: 'tip',
          title: 'Tip pro cvičení v laboratoři',
          content:
            'Pro bezpečné ukončení procesu použijte příkaz `kill -15 <PID>` (SIGTERM – proces má možnost uložit data a zavřít deskriptory). Pouze v případě zatuhnutí použijte `kill -9 <PID>` (SIGKILL – nelze odchytit).'
        }
      }
    ],
    
  quiz_bank: [
    {
      id: "q1",
      text: "Jaký je hlavní rozdíl mezi procesem a vláknem?",
      type: "multiple_choice",
      options: [
        "Vlákno má vlastní oddělený paměťový prostor, proces sdílí paměť.",
        "Proces má vlastní oddělený paměťový prostor, vlákna uvnitř procesu sdílejí paměť.",
        "Proces běží v Kernel mode, vlákno v User mode.",
        "Mezi procesem a vláknem není v Linuxu žádný rozdíl."
      ],
      correct_index: 1,
      points: 1,
      feedback: "Vlákna jsou odlehčená, protože nesou pouze svůj zásobník a registry, ale data a haldu (heap) sdílejí s ostatními vlákny ve stejném procesu."
    },
    {
      id: "q2",
      text: "Které systémové volání se v POSIX/Linuxu používá pro vytvoření nového procesu?",
      type: "multiple_choice",
      options: [
        "create_process()",
        "new()",
        "fork()",
        "clone()"
      ],
      correct_index: 2,
      points: 1,
      feedback: "Systémové volání fork() vytvoří exaktní kopii rodičovského procesu. Volání clone() se typicky používá k vytváření vláken."
    },
    {
      id: "q3",
      text: "Co znamená pojem 'Zombie proces'?",
      type: "multiple_choice",
      options: [
        "Proces, který byl napaden virem.",
        "Proces, který zamrznul a čeká na I/O operaci (např. disk).",
        "Proces, který ukončil svůj běh, ale jeho rodič si ještě nevyzvedl jeho návratový kód (nevolal wait).",
        "Proces, který běží v nekonečné smyčce."
      ],
      correct_index: 2,
      points: 1,
      feedback: "Zombie proces uvolnil své paměťové prostředky, ale jeho PCB (záznam v tabulce procesů) stále existuje, dokud rodič neprovede wait()."
    },
    {
      id: "q4",
      text: "Program volá za sebou fork(); fork(); a poté printf(\"Ahoj\\n\");. Kolikrát se vypíše Ahoj a kolik procesů celkem poběží (včetně původního)?",
      type: "short_answer",
      correct_answer: "4× Ahoj, 4 procesy",
      points: 2,
      feedback: "Každý fork() zdvojnásobí počet běžících procesů: 1 → 2 → 4. Každý z nich vykoná printf, proto 4 výpisy."
    },
    {
      id: "q5",
      text: "V ps vidíš proces ve stavu Z, jehož rodič stále běží. Navrhni a zdůvodni správný postup odstranění zombie.",
      type: "open_ended",
      correct_answer: "kill -9 na zombie nezabere, protože proces už skončil. Je nutné opravit rodiče (doplnit wait()/waitpid() nebo obsluhu SIGCHLD), případně ukončit rodiče – zombie pak adoptuje init/systemd (PID 1) a uklidí ji.",
      points: 3,
      feedback: "Hodnotí se: pochopení, že zombie nelze zabít signálem, identifikace rodiče (PPID) a návrh opravy v kódu."
    }
  ],
  review_questions: [
      {
        id: 'q1',
        question: 'Jakou hodnotu vrací systémové volání fork() v potomkovi a jakou v rodiči?',
        answer: 'V potomkovi vrací 0. V rodiči vrací PID nově vytvořeného potomka (číslo > 0). V případě chyby vrací -1.',
        difficulty: 'easy',
        category: 'teorie'
      },
      {
        id: 'q2',
        question: 'Co znamená technika Copy-On-Write (COW) při volání fork()?',
        answer: 'Při fork() se fyzická paměť RAM nekopíruje ihned, ale pouze se označí stránky paměti jako read-only. Fyzická kopie stránky se vytvoří teprve v okamžiku, kdy rodič nebo potomek do dané paměti zapíše.',
        difficulty: 'medium',
        category: 'teorie'
      },
      {
        id: 'q3',
        question: 'Jaký je rozdíl mezi Zombie procesem a Orphan (sirotkem)?',
        answer: 'Zombie je ukončený proces, jehož návratový kód rodič ještě nepřečetl pomocí wait(). Orphan je běžící proces, jehož rodič už skončil; sirotka adoptuje init/systemd (PID 1).',
        difficulty: 'hard',
        category: 'teorie'
      }
    ]
  },

  ps_sockets: {
    id: 'doc-ps-sockets',
    title: 'Architektura TCP/IP, Síťové Sokety a 3-Way Handshake',
    subtitle: 'Výuková skripta pro předmět Počítačové sítě (PS)',
    subject: 'Operační systémy a počítačové sítě',
    author: 'Mgr. Filip Hanel',
    school: 'Střední průmyslová škola elektrotechnická (SPŠE)',
    targetClass: '3. a 4. ročník SPŠE',
    date: '2026',
    tags: ['TCP', 'UDP', 'IPv4', 'Sokety', '3-Way Handshake', 'Cisco', 'Wireshark'],
    summary:
      'Tato výuková skripta pokrývají transportní vrstvu modelu TCP/IP, princip spojované komunikace protokolu TCP, sekvenční navazování spojení a programování síťového klienta a serveru v jazyce C dle standardu POSIX BSD Sockets.',
    learning_objectives: [
      'Student porovná protokoly TCP a UDP a pro tři zadané aplikace (VoIP, přenos souboru, DNS dotaz) obhájí volbu transportního protokolu.',
      'Student analyzuje záznam navazování spojení (SYN, SYN-ACK, ACK) a určí, ve kterém kroku a proč spojení selhalo.',
      'Student implementuje v jazyce C základní TCP server (socket(), bind(), listen(), accept()) s kontrolou návratových hodnot.',
      'Student diagnostikuje naslouchající porty pomocí ss a netstat a posoudí bezpečnostní rozdíl mezi vazbou na 0.0.0.0 a 127.0.0.1.'
    ],
    sections: [
      {
        id: 'sec-ps-1',
        title: '1. Transportní vrstva: Porovnání TCP vs. UDP',
        level: 1,
        content:
          'Transportní vrstva zajišťuje logickou komunikaci mezi procesy běžícími na různých hostitelích. K identifikaci procesů se používají 16bitová čísla portů (0 až 65535).',
        table: {
          headers: ['Vlastnost', 'TCP (Transmission Control Protocol)', 'UDP (User Datagram Protocol)'],
          rows: [
            ['Typ komunikace', 'Spojovaná (před přenosem se naváže relace)', 'Nespojovaná (datagramy bez relace)'],
            ['Spolehlivost', 'Garantované doručení + potvrzování (ACK)', 'Nespolehlivá (žádné potvrzování)'],
            ['Pořadí paketů', 'Garantováno (pomocí Sequence Number)', 'Negarantováno (pakety mohou dojít napřeskáčku)'],
            ['Řízení toku a zahlcení', 'Ano (Sliding Window, Slow Start, Reno)', 'Ne (aplikace odesílá maximální rychlostí)'],
            ['Režie hlavičky', '20 až 60 bajtů', 'Přesně 8 bajtů'],
            ['Příklady použití', 'HTTP/HTTPS, SSH, FTP, SQL databáze', 'DNS, DHCP, VoIP, Online hry, Video streaming']
          ]
        },
        chart: {
          type: 'bar',
          title: 'Porovnání režie přenosu a propustnosti TCP vs UDP v LAN (10 Gbps)',
          description: 'Maximální využitelná datová propustnost payloadu při standardním MTU 1500 bajtů.',
          xAxisLabel: 'Užitečná propustnost (Gbps)',
          data: [
            { label: 'UDP Raw Stream (min. režie)', value: 9.85, color: '#34d399', unit: 'Gbps' },
            { label: 'TCP Single Stream (Flow Control)', value: 9.42, color: '#38bdf8', unit: 'Gbps' },
            { label: 'TCP s vysokou ztrátovostí (1% Packet Loss)', value: 4.80, color: '#f87171', unit: 'Gbps' }
          ]
        }
      },
      {
        id: 'sec-ps-2',
        title: '2. Navázání spojení: TCP 3-Way Handshake',
        level: 1,
        content:
          'Před zahájením obousměrného přenosu dat musí klient a server synchronizovat své počáteční sekvenční čísla (ISN - Initial Sequence Number). Tento proces se nazývá 3-cestný handshake.',
        mermaid_diagram: `sequenceDiagram
    autonumber
    participant K as Klient (SYN_SENT)
    participant S as Server (LISTEN -> SYN_RCVD -> ESTABLISHED)
    
    Note over K,S: 1. Krok: Žádost o spojení
    K->>S: TCP [SYN] Seq=1000, Win=65535
    Note over S: Server alokuje TCB buffer
    
    Note over K,S: 2. Krok: Potvrzení a odpověď serveru
    S->>K: TCP [SYN, ACK] Seq=5000, Ack=1001, Win=65535
    Note over K: Klient přechází do ESTABLISHED
    
    Note over K,S: 3. Krok: Potvrzení klienta
    K->>S: TCP [ACK] Seq=1001, Ack=5001
    Note over K,S: Spojení je NAVÁZÁNO (ESTABLISHED) - Zahájen obousměrný přenos dat!`,
        callout: {
          type: 'warning',
          title: 'Bezpečnostní útok: SYN Flood',
          content:
            'Pokud útočník odešle tisíce paketů `SYN` s podvrženou IP adresou a nedokončí 3. krok (`ACK`), server zahltí paměť čekajícími polootevřenými spojeními. Obrana: Zapnutí **SYN Cookies** v Linux kernelu (`sysctl -w net.ipv4.tcp_syncookies=1`).'
        }
      },
      {
        id: 'sec-ps-3',
        title: '3. Programování soketů v C: POSIX Server',
        level: 1,
        content:
          'Základní posloupnost volání pro TCP server v jazyce C na Linuxu.',
        code: {
          language: 'c',
          highlight_lines: '6,14,17,21',
          snippet: `#include <stdio.h>
#include <string.h>
#include <unistd.h>
#include <arpa/inet.h>

int main() {
    // 1. Vytvoření socket deskriptoru (IPv4, TCP)
    int server_fd = socket(AF_INET, SOCK_STREAM, 0);
    
    struct sockaddr_in serv_addr;
    memset(&serv_addr, 0, sizeof(serv_addr));
    serv_addr.sin_family = AF_INET;
    serv_addr.sin_addr.s_addr = INADDR_ANY; // Naslouchat na všech rozhraních
    serv_addr.sin_port = htons(8080);       // Host to Network Short

    // 2. Přiřazení adresy a portu k socketu
    bind(server_fd, (struct sockaddr*)&serv_addr, sizeof(serv_addr));

    // 3. Povolení příchozích spojení (fronta velikosti 5)
    listen(server_fd, 5);
    printf("[SERVER] Server naslouchá na portu 8080/TCP...\\n");

    // 4. Přijetí příchozího spojení (blokující volání)
    struct sockaddr_in client_addr;
    socklen_t addr_len = sizeof(client_addr);
    int client_socket = accept(server_fd, (struct sockaddr*)&client_addr, &addr_len);
    printf("[SERVER] Připojen klient z IP: %s\\n", inet_ntoa(client_addr.sin_addr));

    char buffer[256] = "HTTP/1.1 200 OK\\r\\nContent-Length: 13\\r\\n\\r\\nAhoj SPSE!";
    write(client_socket, buffer, strlen(buffer));

    close(client_socket);
    close(server_fd);
    return 0;
}`
        }
      },
      {
        id: 'sec-ps-4',
        title: '4. Diagnostika síťových soketů v Linuxu',
        level: 1,
        content:
          'Moderní nástroj `ss` (Socket Statistics) nahrazuje zastaralý `netstat` a poskytuje detailní informace o TCP socketech v reálném čase.',
        terminal: {
          command: 'ss -tlpn',
          output: `State      Recv-Q Send-Q  Local Address:Port   Peer Address:Port Process
LISTEN     0      128           0.0.0.0:22          0.0.0.0:*    users:(("sshd",pid=820,fd=3))
LISTEN     0      5             0.0.0.0:8080        0.0.0.0:*    users:(("server_c",pid=4512,fd=3))
LISTEN     0      511         127.0.0.1:3000        0.0.0.0:*    users:(("node",pid=174,fd=19))`
        }
      }
    ],
    
  quiz_bank: [
    {
      id: "q-ps-quiz-1",
      text: "Server po spuštění v ss ukazuje 0.0.0.0:36895 místo očekávaného portu 8080. Jaká chyba v kódu je nejpravděpodobnější příčinou?",
      type: "multiple_choice",
      options: [
        "Chybí volání listen(), proto jádro přidělilo náhodný port.",
        "Port byl nastaven jako address.sin_port = 8080 bez převodu htons().",
        "Server byl spuštěn bez práv roota.",
        "Místo SOCK_STREAM byl použit SOCK_DGRAM."
      ],
      correct_index: 1,
      points: 2,
      feedback: "8080 = 0x1F90. Na little-endian x86 se bez htons() bajty prohodí na 0x901F = 36895. Proto je nutná konverze do síťového pořadí bajtů (Big-Endian)."
    },
    {
      id: "q-ps-quiz-2",
      text: "Výpis ss -tulpn ukazuje dva naslouchající sokety: 0.0.0.0:8080 a 127.0.0.1:3000. Která tvrzení jsou pravdivá?",
      type: "multiple_select",
      options: [
        "Na port 8080 se lze připojit i z jiného PC v učebně.",
        "Na port 3000 se lze připojit jen z tohoto počítače.",
        "Na port 3000 se lze připojit z celé sítě 192.168.10.0/24.",
        "Vazba na 0.0.0.0 zvětšuje útočnou plochu služby."
      ],
      correct_indices: [0, 1, 3],
      points: 2,
      feedback: "0.0.0.0 naslouchá na všech rozhraních (dostupné ze sítě), 127.0.0.1 jen na loopbacku. Služby, které nemají být veřejné, se vážou na 127.0.0.1."
    },
    {
      id: "q-ps-quiz-3",
      text: "Seřaď a posuď: klient pošle SYN, ale od serveru nikdy nepřijde SYN-ACK. Ve kterém stavu zůstane soket klienta?",
      type: "short_answer",
      correct_answer: "SYN-SENT",
      points: 1,
      feedback: "Klient po odeslání SYN čeká ve stavu SYN-SENT. Typická příčina: firewall zahazuje pakety nebo na cílovém portu nikdo nenaslouchá a RST je filtrován."
    },
    {
      id: "q-ps-quiz-4",
      text: "Navrhni, jakým postupem v CLI ověříš, že tvůj C server skutečně naslouchá na portu 8080/TCP a že se k němu lze připojit. Uveď příkazy a co v jejich výstupu kontroluješ.",
      type: "open_ended",
      correct_answer: "1) ss -tlnp | grep 8080 – stav LISTEN, adresa 0.0.0.0:8080 a PID procesu serveru. 2) Z jiného terminálu/PC: nc -v <IP> 8080 nebo telnet <IP> 8080 – úspěšné spojení. 3) Volitelně tcpdump/Wireshark – průběh SYN, SYN-ACK, ACK.",
      points: 3,
      feedback: "Hodnotí se: správná volba nástrojů, interpretace výstupu (LISTEN, adresa, PID) a ověření spojení z druhé strany."
    }
  ],
  review_questions: [
      {
        id: 'q-ps-1',
        question: 'Proč je nutné volat funkci htons() při nastavování čísla portu?',
        answer: 'Protože architektury x86 používají pořadí bajtů Little-Endian, zatímco síťové protokoly (Network Byte Order) vyžadují Big-Endian. Funkce htons() (Host To Network Short) převede 16bitové číslo do správného síťového formátu.',
        difficulty: 'medium',
        category: 'kod'
      },
      {
        id: 'q-ps-2',
        question: 'Které příznaky (TCP Flags) jsou nastaveny ve 2. kroku 3-Way Handshake?',
        answer: 'V paketu odeslaném serverem jsou nastaveny příznaky SYN a ACK (SYN-ACK paket).',
        difficulty: 'easy',
        category: 'teorie'
      }
    ]
  },
  www_servers: {
    id: 'doc-www-servers',
    title: 'WWW servery: Apache (httpd), Nginx, Reverse Proxy, Caddy a HTTPS',
    subtitle: 'Studijní výpisky a konfigurační šablony pro 4. ročník (AlmaLinux)',
    subject: 'Počítačové sítě a serverové služby (4.Op)',
    author: 'Mgr. Filip Hanel',
    school: 'VOŠ a SPŠE Františka Křižíka',
    targetClass: '4. ročník SPŠE (4.Op)',
    date: '2026',
    tags: ['WWW servery', 'Apache httpd', 'AlmaLinux', '.htaccess', 'VirtualHost', 'Nginx', 'Reverse Proxy', 'Caddy', 'HTTPS'],
    summary:
      'Komplexní přehled fungování webových serverů a klientů v architektuře klient–server, jejich tržního uplatnění a praktické konfigurace Apache (httpd), Nginx (včetně reverse proxy), Caddy a zabezpečení pomocí HTTPS/TLS na systému AlmaLinux.',
    learning_objectives: [
      'Student popíše průběh HTTP/HTTPS spojení v architektuře klient–server (DNS překlad, TCP/TLS handshake, role hlavičky Host na portech 80/443).',
      'Student porovná hlavní webové klienty (Blink, WebKit, Gecko, curl) a servery (Nginx, Apache httpd, Cloudflare, LiteSpeed, IIS, Caddy) a objasní jejich podíly.',
      'Student na AlmaLinuxu nakonfiguruje Apache httpd (httpd.conf, VirtualHost s vlastním <Directory>, .htaccess s AllowOverride) i Nginx (server {}, root, proxy_pass) a přepíše nasazení do Caddyfile.',
      'Student z konfigurace a logů odhalí příčiny chyb 403 Forbidden, 404 Not Found a 502 Bad Gateway (včetně SELinux kontextů a booleanů).',
      'Student posoudí požadavky nasazení a zdůvodní volbu mezi Apache httpd, Nginx a Caddy včetně nasazení HTTPS.'
    ],
    sources: [
      {
        title: 'Apache HTTP Server 2.4 Documentation',
        url: 'https://httpd.apache.org/docs/2.4/',
        kind: 'dokumentace'
      },
      {
        title: 'Nginx Official Documentation (Beginner’s Guide & Reverse Proxy)',
        url: 'https://nginx.org/en/docs/',
        kind: 'dokumentace'
      },
      {
        title: 'Caddy v2 Documentation — Automatic HTTPS & Caddyfile',
        url: 'https://caddyserver.com/docs/',
        kind: 'dokumentace'
      },
      {
        title: 'W3Techs Web Server Usage Statistics & StatCounter GlobalStats',
        url: 'https://w3techs.com/technologies/overview/web_server',
        kind: 'statistika'
      }
    ],
    sections: [
      {
        id: 'sec-www-1',
        title: '1. Architektura klient–server a HTTP/HTTPS komunikace',
        level: 1,
        content:
          'Webová komunikace stojí na asymetrickém modelu klient–server. Klient (webový prohlížeč nebo CLI nástroj jako `curl`) aktivně zahajuje spojení a odesílá požadavek (`HTTP Request`), zatímco WWW server pasivně naslouchá na TCP portu `80` (HTTP) nebo `443` (HTTPS) a vrací odpověď (`HTTP Response`) se stavovým kódem a obsahem.',
        bullet_points: [
          '<strong>DNS překlad:</strong> Převede doménové jméno (např. <code>intranet.skola.local</code>) na IP adresu serveru před otevřením TCP spojení.',
          '<strong>Hlavička Host (HTTP/1.1):</strong> Povinná hlavička umožňující hostovat desítky domén na jediné IP adrese (Name-based VirtualHost).',
          '<strong>Stavové kódy:</strong> <code>200 OK</code> (úspěch), <code>301/302</code> (přesměrování), <code>403 Forbidden</code> (odepřen přístup / chybí Directory / SELinux), <code>404 Not Found</code> (chybný DocumentRoot/URI), <code>502 Bad Gateway</code> (nedostupný backend za reverzní proxy).'
        ],
        mermaid_diagram: `sequenceDiagram
    participant K as Klient (Prohlížeč / curl)
    participant D as DNS Server
    participant S as WWW Server (:80 / :443)
    participant B as DocumentRoot / Backend
    K->>D: 1. DNS dotaz www.skola.local (A / AAAA)
    D-->>K: IP adresa serveru
    K->>S: 2. TCP 3-way handshake (+ 3. TLS handshake u :443)
    K->>S: 4. HTTP/1.1 GET / (Host: www.skola.local)
    S->>B: Čtení souboru nebo proxy_pass
    B-->>S: HTML / JSON data
    S-->>K: HTTP/1.1 200 OK + obsah`
      },
      {
        id: 'sec-www-2',
        title: '2. WWW klienti a servery — přehled a interpretace tržních podílů',
        level: 1,
        content:
          'Na straně klientů (StatCounter Global včetně mobilů) dominují prohlížeče s jádrem Blink + V8 (Google Chrome ~65 %, Microsoft Edge ~5 %), následované Apple Safari (~18 %, WebKit + JavaScriptCore) a nezávislým Mozilla Firefoxem (~3 %, Gecko + SpiderMonkey). Pro správu serverů přes SSH jsou klíčové CLI nástroje `curl` (`curl -vI`) a `wget`. U serverů součet podílů na W3Techs přesahuje 100 %, protože mnoho webů využívá Cloudflare jako Edge CDN/reverzní proxy před origin serverem (Nginx či Apache).',
        table: {
          headers: ['WWW server / platforma', 'Podíl (W3Techs)', 'Architektura a typické uplatnění'],
          rows: [
            ['Nginx', '~34 %', 'Event-driven (asynchronní); vysoká zátěž, statika, reverse proxy, load balancing'],
            ['Apache HTTP Server (httpd)', '~29 %', 'Modulární (MPM); sdílený webhosting, .htaccess, PHP/WordPress'],
            ['Cloudflare Server', '~23 %', 'Globální Edge CDN/WAF a ochrana proti DDoS před origin serverem'],
            ['LiteSpeed / OpenLiteSpeed', '~13 %', 'Event-driven s HTTP/3 (komerční edice plně čte .htaccess, OpenLiteSpeed jen rewrite)'],
            ['Microsoft IIS', '~5 %', 'Integrovaný ve Windows Serveru; ASP.NET, firemní intranety s Active Directory'],
            ['Caddy', '< 1 % (rostoucí)', 'Jazyk Go; rychlé nasazení moderních aplikací s plně automatickým HTTPS']
          ]
        }
      },
      {
        id: 'sec-www-3',
        title: '3. Apache HTTP Server (httpd) na AlmaLinuxu — httpd.conf, .htaccess a VirtualHost',
        level: 1,
        content:
          'V distribucích rodiny RHEL/AlmaLinux se Apache instaluje jako balíček `httpd`. Hlavní konfigurace leží v `/etc/httpd/conf/httpd.conf`, jednotlivé virtuální weby v `/etc/httpd/conf.d/*.conf`, výchozí `DocumentRoot` v `/var/www/html` a logy v `/var/log/httpd/`.',
        bullet_points: [
          '<strong>httpd.conf:</strong> Globální direktivy <code>ServerRoot</code>, <code>Listen 80</code>, <code>User/Group apache</code>, <code>DocumentRoot</code>, <code>&lt;Directory&gt;</code> a <code>IncludeOptional conf.d/*.conf</code>.',
          '<strong>.htaccess:</strong> Umožňuje úpravy za běhu bez restartu <code>httpd</code>, ale vyžaduje <code>AllowOverride All</code> a snižuje výkon opakovaným čtením disku.',
          '<strong>VirtualHost na AlmaLinuxu:</strong> Každý nový <code>DocumentRoot</code> mimo <code>/var/www/html</code> musí mít vlastní blok <code>&lt;Directory&gt;</code> s <code>Require all granted</code>, jinak vrací <code>403 Forbidden</code>.'
        ],
        terminal: {
          command: 'sudo dnf install -y httpd && sudo httpd -t && sudo systemctl enable --now httpd && sudo firewall-cmd --permanent --add-service={http,https} && sudo firewall-cmd --reload',
          output: 'Syntax OK\nCreated symlink /etc/systemd/system/multi-user.target.wants/httpd.service -> /usr/lib/systemd/system/httpd.service.\nsuccess\nsuccess'
        },
        code: {
          language: 'apache',
          highlight_lines: '2,5,8-12,17-24',
          snippet: `# 1) Výběr z /etc/httpd/conf/httpd.conf
ServerRoot "/etc/httpd"
Listen 80
User apache
Group apache
DocumentRoot "/var/www/html"

<Directory "/var/www/html">
    Options -Indexes +FollowSymLinks
    AllowOverride None
    Require all granted
</Directory>
IncludeOptional conf.d/*.conf

# 2) Šablona VirtualHost v /etc/httpd/conf.d/skola-vhosts.conf
<VirtualHost *:80>
    ServerName intranet.skola.local
    DocumentRoot "/var/www/intranet"
    <Directory "/var/www/intranet">
        AllowOverride All
        Require all granted
    </Directory>
    ErrorLog  /var/log/httpd/intranet_error.log
    CustomLog /var/log/httpd/intranet_access.log combined
</VirtualHost>

# 3) Ukázka /var/www/intranet/.htaccess
Options -Indexes
RewriteEngine On
RewriteCond %{HTTPS} !=on
RewriteRule ^ https://%{HTTP_HOST}%{REQUEST_URI} [L,R=301]
ErrorDocument 404 /chyby/404.html`
        },
        callout: {
          type: 'warning',
          title: 'SELinux a firewall na AlmaLinuxu',
          content:
            'Při zakládání vlastního DocumentRoot (např. /var/www/intranet) obnovte SELinux kontext přes `sudo restorecon -Rv /var/www` (`httpd_sys_content_t`) a otevřete porty ve `firewalld`.'
        }
      },
      {
        id: 'sec-www-4',
        title: '4. Nginx — architektura, nginx.conf, root a bloky server {}',
        level: 1,
        content:
          'Nginx využívá asynchronní event-driven architekturu (`master` + `worker` procesy), díky které obslouží tisíce souběžných spojení s nízkou spotřebou RAM. Hlavní soubor je `/etc/nginx/nginx.conf` (pozor: na AlmaLinuxu již obsahuje výchozí `default_server` na portu 80) a virtuální weby se ukládají do `/etc/nginx/conf.d/*.conf`.',
        bullet_points: [
          '<strong>Žádná podpora .htaccess:</strong> Nginx soubory <code>.htaccess</code> nepodporuje — všechna pravidla jsou centrálně v konfiguraci (vyšší výkon).',
          '<strong>Blok server {} a direktiva root:</strong> Nahrazují <code>&lt;VirtualHost&gt;</code> a <code>DocumentRoot</code> z Apache; každý příkaz musí končit středníkem <code>;</code>.',
          '<strong>Kontrola a reload bez výpadku:</strong> <code>sudo nginx -t && sudo systemctl reload nginx</code>.'
        ],
        code: {
          language: 'nginx',
          highlight_lines: '3,4,6,9,13,14',
          snippet: `# /etc/nginx/conf.d/web.skola.local.conf
server {
    listen 80;
    server_name web.skola.local www.web.skola.local;

    root /var/www/web;
    index index.html index.htm;

    location / {
        try_files $uri $uri/ =404;
    }

    access_log /var/log/nginx/web_access.log;
    error_log  /var/log/nginx/web_error.log;
}`
        }
      },
      {
        id: 'sec-www-5',
        title: '5. Reverse Proxy (Nginx), Caddy a zabezpečení HTTPS (TLS 1.3)',
        level: 1,
        content:
          'Aplikační servery (Node.js na `:3000`, Python/Gunicorn na `:8000`) neběží přímo na portech 80/443, ale za reverzní proxy (Nginx nebo Caddy), která ukončuje TLS spojení (HTTPS), kešuje statiku a přeposílá požadavky na lokální backend.',
        bullet_points: [
          '<strong>Nginx Reverse Proxy:</strong> Direktiva <code>proxy_pass</code> + hlavičky <code>Host</code>, <code>X-Real-IP</code>, <code>X-Forwarded-For</code>, <code>X-Forwarded-Proto</code>. Při chybě <code>502 Bad Gateway</code> na AlmaLinuxu povolte SELinux boolean <code>sudo setsebool -P httpd_can_network_connect 1</code>.',
          '<strong>Caddy (/etc/caddy/Caddyfile):</strong> Moderní server v Go; pro veřejné domény automaticky získá a obnovuje Let’s Encrypt certifikát přes ACME (pro školní <code>*.local</code> domény použijte <code>tls internal</code>).',
          '<strong>HTTPS (TLS 1.3):</strong> Zaručuje důvěrnost (šifrování), integritu (ochrana proti změně dat) a autentizaci serveru (X.509 certifikát).'
        ],
        code: {
          language: 'nginx',
          highlight_lines: '6-11,17-19,22-25',
          snippet: `# A) Nginx Reverse Proxy (/etc/nginx/conf.d/app-proxy.conf)
server {
    listen 80;
    server_name app.skola.local;
    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host              $host;
        proxy_set_header X-Real-IP         $remote_addr;
        proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}

# B) Ekvivalent v Caddy (/etc/caddy/Caddyfile) s automatickým HTTPS
app.skola.cz {
    reverse_proxy 127.0.0.1:3000
}

# C) Caddy v lokální školní síti (*.local)
app.skola.local {
    tls internal
    reverse_proxy 127.0.0.1:3000
}`
        }
      }
    ],
    quiz_bank: [
      {
        id: 'q-www-0',
        text: 'K čemu slouží povinná hlavička Host: v protokolu HTTP/1.1?',
        type: 'multiple_choice',
        options: [
          'Umožňuje jednomu WWW serveru na jediné IP adrese rozlišit, který virtuální web (VirtualHost) klient požaduje.',
          'Šifruje přenášené heslo uživatele místo protokolu TLS.',
          'Určuje MAC adresu výchozí brány v lokální síti.',
          'Nahrazuje překlad doménového jména přes DNS server.'
        ],
        correct_index: 0,
        points: 1,
        feedback: 'Díky hlavičce Host: (např. Host: intranet.skola.local) může jeden server na jedné IP adrese obsluhovat desítky různých domén.'
      },
      {
        id: 'q-www-1',
        text: 'Kde se na AlmaLinuxu standardně nachází hlavní konfigurační soubor Apache (httpd) a složka pro virtuální weby?',
        type: 'multiple_choice',
        options: [
          '/etc/httpd/conf/httpd.conf a /etc/httpd/conf.d/*.conf',
          '/etc/apache2/apache2.conf a /etc/apache2/sites-enabled/',
          '/var/www/html/httpd.conf a /var/www/vhosts/',
          '/usr/share/httpd/config.ini a /etc/vhosts.d/'
        ],
        correct_index: 0,
        points: 1,
        feedback: 'Rodina RHEL/AlmaLinux používá název služby httpd a strukturu /etc/httpd/conf/httpd.conf + /etc/httpd/conf.d/*.conf.'
      },
      {
        id: 'q-www-2',
        text: 'Jaká direktiva v httpd.conf nebo VirtualHostu musí být zapnuta, aby Apache vůbec zpracovával soubor .htaccess?',
        type: 'multiple_choice',
        options: [
          'AllowOverride All',
          'Options +Indexes',
          'EnableHtaccess On',
          'Require all granted'
        ],
        correct_index: 0,
        points: 1,
        feedback: 'Při výchozím AllowOverride None Apache soubory .htaccess úplně ignoruje.'
      },
      {
        id: 'q-www-3',
        text: 'Která tvrzení platí pro server Nginx? (Vyber všechna správná)',
        type: 'multiple_select',
        options: [
          'Využívá asynchronní event-driven architekturu s nízkou spotřebou RAM.',
          'Nepodporuje soubory .htaccess — pravidla jsou centrálně v konfiguraci.',
          'Virtuální hostitelé se definují pomocí bloků server {} a direktivy root.',
          'Vyžaduje Windows Server a Active Directory.'
        ],
        correct_indices: [0, 1, 2],
        points: 2,
        feedback: 'Nginx je multiplatformní (primárně Linux), event-driven, nepoužívá .htaccess a definuje vhosty v blocích server {}.'
      },
      {
        id: 'q-www-4',
        text: 'Nginx na AlmaLinuxu jako reverse proxy vrací 502 Bad Gateway, přestože backend na 127.0.0.1:3000 lokálně přes curl funguje. Jaký příkaz nejčastěji vyřeší blokaci SELinuxem?',
        type: 'short_answer',
        correct_answer: 'setsebool -P httpd_can_network_connect 1',
        accepted_variants: [
          'sudo setsebool -P httpd_can_network_connect 1',
          'setsebool -P httpd_can_network_connect on',
          'sudo setsebool -P httpd_can_network_connect on',
          'setsebool -P httpd_can_network_connect=1',
          'sudo setsebool -P httpd_can_network_connect=1'
        ],
        points: 2,
        feedback: 'SELinux ve výchozím stavu zakazuje webovému serveru otevírat odchozí síťová spojení na backend porty.'
      },
      {
        id: 'q-www-5',
        text: 'Jaká je hlavní výhoda webového serveru Caddy oproti ručně konfigurovanému Apache nebo Nginxu?',
        type: 'multiple_choice',
        options: [
          'Automatické získání a obnova HTTPS (TLS) certifikátů přes ACME a velmi stručný Caddyfile.',
          'Plná kompatibilita se všemi .htaccess soubory z Apache.',
          'Je integrován přímo do jádra Windows Serveru místo IIS.',
          'Nepotřebuje DNS záznamy pro veřejné domény.'
        ],
        correct_index: 0,
        points: 1,
        feedback: 'Caddy vyniká automatickým HTTPS z krabice a extrémně stručnou konfigurací v souboru Caddyfile.'
      },
      {
        id: 'q-www-6',
        text: 'Analyzujte úryvek VirtualHostu na AlmaLinuxu. Jaký HTTP stavový kód klient nejpravděpodobněji dostane a proč?',
        type: 'multiple_choice',
        code_snippet: {
          language: 'apache',
          code: '<VirtualHost *:80>\n    ServerName moodle.skola.local\n    DocumentRoot "/var/www/moodle"\n</VirtualHost>'
        },
        options: [
          '403 Forbidden — chybí blok <Directory "/var/www/moodle"> s direktivou Require all granted.',
          '200 OK — Apache na AlmaLinuxu automaticky povoluje čtení celého disku.',
          '502 Bad Gateway — v bloku VirtualHost chybí proxy_pass.',
          '301 Moved Permanently — Apache automaticky přesměruje port 80 na 443.'
        ],
        correct_index: 0,
        points: 2,
        feedback: 'Na AlmaLinuxu má kořenový adresář výchozí Require all denied a povolena je jen složka /var/www/html. Každý nový DocumentRoot mimo ni proto vyžaduje vlastní <Directory> s Require all granted.'
      },
      {
        id: 'q-www-7',
        text: 'Které tři bezpečnostní vlastnosti zajišťuje protokol HTTPS (TLS)?',
        type: 'open_ended',
        correct_answer: 'Důvěrnost (šifrování přenosu), integritu (ochrana dat před změnou po cestě) a autentizaci serveru (ověření identity pomocí X.509 certifikátu vydaného důvěryhodnou CA).',
        points: 2,
        feedback: 'Hodnotí se všechny tři pilíře: důvěrnost, integrita a ověření identity serveru.'
      }
    ],
    review_questions: [
      {
        id: 'q-www-rev-1',
        question: 'Proč se na produkčních serverech doporučuje místo .htaccess zapisovat pravidla přímo do VirtualHost konfigurace?',
        answer: 'Apache při povoleném .htaccess prohledává při každém HTTP požadavku všechny nadřazené složky v cestě, což zvyšuje zátěž disku a zpomaluje odezvu.',
        difficulty: 'medium',
        category: 'teorie'
      },
      {
        id: 'q-www-rev-2',
        question: 'Jak ověříte syntaxi konfigurace Apache a Nginx před přenačtením služby?',
        answer: 'Pro Apache příkazem sudo httpd -t (nebo apachectl configtest), pro Nginx příkazem sudo nginx -t.',
        difficulty: 'easy',
        category: 'konfigurace'
      },
      {
        id: 'q-www-rev-3',
        question: 'Podle čeho zvolíte v praxi mezi Apache httpd, Nginx a Caddy?',
        answer: 'Apache httpd pro sdílený hosting a PHP aplikace vyžadující .htaccess; Nginx pro vysokou souběžnost, statiku a reverse proxy/load balancing; Caddy pro rychlé nasazení aplikací a kontejnerů s bezúdržbovým automatickým HTTPS.',
        difficulty: 'medium',
        category: 'konfigurace'
      }
    ]
  },
  www_servers_v2: {
    id: 'doc-www-servers-v2',
    title: 'WWW servery — verze II: Apache (httpd), Nginx, Reverse Proxy, Caddy a HTTPS',
    subtitle: 'Pedagogicky optimalizované výpisky, šablony a diagnostika pro 4. ročník (AlmaLinux)',
    subject: 'Počítačové sítě a serverové služby (4.Op)',
    author: 'Mgr. Filip Hanel',
    school: 'VOŠ a SPŠE Františka Křižíka',
    targetClass: '4. ročník SPŠE (4.Op)',
    date: '2026',
    tags: ['WWW servery', 'Verze II', 'Apache httpd', 'AlmaLinux', 'SELinux', '.htaccess', 'VirtualHost', 'Nginx', 'Reverse Proxy', 'Caddy', 'HTTPS'],
    summary:
      'Druhá, pedagogicky přepracovaná verze studijního materiálu pro 4. ročník SPŠE (2× 45 min nebo 90 min lab). Obsahuje konkrétní diagnostické scénáře na AlmaLinuxu (curl -H, SELinux 403/502, fallback VirtualHost), komentované konfigurační šablony a rozhodovací matici.',
    learning_objectives: [
      'Student na základě HTTP požadavku a odpovědi rozliší příčiny chyb 403, 404 a 502 a pomocí curl -I -H, ss -tulpn, ls -Z a error_log lokalizuje chybu v konfiguraci nebo SELinuxu.',
      'Student na AlmaLinuxu zprovozní dva izolované weby přes VirtualHost (Apache httpd) s vlastním DocumentRoot a ověří funkci bez zásahu do DNS.',
      'Student nasadí v Nginxu blok server {} i reverzní proxy (proxy_pass) před aplikaci na 127.0.0.1:3000 se zachováním hlaviček klienta a povolí odchozí komunikaci v SELinuxu.',
      'Student porovná architekturu Apache (MPM + .htaccess), Nginx (event-driven + conf.d) a Caddy (Caddyfile + ACME / tls internal) a obhájí volbu technologie pro zadaný scénář.'
    ],
    sections: [
      {
        id: 'sec-www2-1',
        title: '1. Klient–server, HTTP dialog a diagnostika v labu',
        level: 1,
        content:
          'Klient (prohlížeč Chrome ~65 %, Safari ~18 %, Edge ~5 %, Firefox ~3 % nebo CLI nástroj curl) iniciuje spojení na TCP port 80 (HTTP) či 443 (HTTPS). Po překladu DNS proběhne TCP a případně TLS handshake. V HTTP/1.1 je povinná hlavička Host:, aby server rozlišil virtuální weby na jedné IP adrese.',
        mermaid_diagram: `sequenceDiagram
    participant K as PC-01 (192.168.10.11)
    participant D as DNS / hosts
    participant S as AlmaLinux (192.168.10.50)
    K->>D: Překlad intranet.skola.local
    D-->>K: 192.168.10.50
    K->>S: TCP + TLS + GET / (Host: intranet.skola.local)
    S-->>K: HTTP/1.1 200 OK`,
        terminal: {
          command: 'curl -I -H "Host: moodle.skola.local" http://192.168.10.50',
          output: 'HTTP/1.1 200 OK\nServer: Apache/2.4.62 (AlmaLinux)\nContent-Type: text/html; charset=UTF-8'
        },
        bullet_points: [
          '<strong>403 Forbidden:</strong> Chyba práv průchodu (+x), chybějící index bez Options +Indexes nebo špatný SELinux kontext.',
          '<strong>404 Not Found:</strong> Špatná cesta DocumentRoot / root nebo neexistující soubor.',
          '<strong>502 Bad Gateway:</strong> Reverzní proxy se nedokáže spojit s backendem (mrtvý proces nebo blokace SELinuxem).'
        ]
      },
      {
        id: 'sec-www2-2',
        title: '2. Přehled WWW serverů a tržní podíly',
        level: 1,
        content:
          'Volba WWW serveru závisí na architektuře zpracování spojení (procesově/vláknový MPM u Apache vs. asynchronní event-driven smyčka u Nginxu řešící problém C10K) a provozních požadavcích.',
        table: {
          headers: ['WWW server', 'Podíl (W3Techs)', 'Architektura', 'Hlavní uplatnění'],
          rows: [
            ['Nginx', '~34 %', 'Event-driven', 'Vysoká zátěž, statika, reverse proxy, load balancer'],
            ['Apache (httpd)', '~29 %', 'Modulární MPM', 'Sdílený webhosting, .htaccess, PHP/CMS'],
            ['Cloudflare Server', '~23 %', 'Edge / CDN', 'WAF, DDoS ochrana a kešování před cílovým serverem'],
            ['LiteSpeed', '~13 %', 'Event-driven', 'Hosting s nativním HTTP/3 a čtením .htaccess'],
            ['Microsoft IIS', '~5 %', 'Windows Server', 'ASP.NET a firemní intranety s Active Directory'],
            ['Caddy', '< 1 % (rostoucí)', 'Go + ACME', 'Kontejnery a rychlé nasazení s automatickým HTTPS']
          ]
        }
      },
      {
        id: 'sec-www2-3',
        title: '3. Apache (httpd) na AlmaLinuxu: httpd.conf, .htaccess, VirtualHost a SELinux',
        level: 1,
        content:
          'Na AlmaLinuxu leží hlavní konfigurace v `/etc/httpd/conf/httpd.conf` a jednotlivé weby v `/etc/httpd/conf.d/*.conf`. Výchozí `AllowOverride None` ignoruje `.htaccess`; pro lokální přepis pravidel bez reloadu je nutné `AllowOverride All` (za cenu vyšší zátěže disku). První načtený VirtualHost slouží jako fallback pro neznámé domény a přímé IP dotazy.',
        code: {
          language: 'apache',
          highlight_lines: '2,3,4,7',
          snippet: `# /etc/httpd/conf.d/skola-vhosts.conf
<VirtualHost *:80>
    ServerName intranet.skola.local
    DocumentRoot /var/www/intranet
    <Directory "/var/www/intranet">
        Options -Indexes
        AllowOverride All
        Require all granted
    </Directory>
    ErrorLog  /var/log/httpd/intranet_error.log
    CustomLog /var/log/httpd/intranet_access.log combined
</VirtualHost>`
        },
        terminal: {
          command: 'ls -Zd /var/www/intranet && sudo restorecon -Rv /var/www/intranet && sudo httpd -t',
          output: 'Relabeled /var/www/intranet to system_u:object_r:httpd_sys_content_t:s0\nSyntax OK'
        },
        callout: {
          type: 'warning',
          title: 'Nejčastější chyba v labu: mv z /home do /var/www',
          content:
            'Příkaz mv přenese původní SELinux kontext user_home_t. Apache pak vrací 403 Forbidden i při chmod 755. Kontext vždy opravte příkazem sudo restorecon -Rv /var/www.'
        }
      },
      {
        id: 'sec-www2-4',
        title: '4. Nginx na AlmaLinuxu: server {}, root a try_files',
        level: 1,
        content:
          'Nginx nepoužívá `.htaccess` — veškerá pravidla patří do `/etc/nginx/conf.d/*.conf`. Pozor: výchozí `/etc/nginx/nginx.conf` na AlmaLinuxu už definuje defaultní `server {}` na portu 80. Před každým přenačtením spusťte `sudo nginx -t && sudo systemctl reload nginx`.',
        code: {
          language: 'nginx',
          highlight_lines: '3,4,6,8',
          snippet: `# /etc/nginx/conf.d/web.skola.local.conf
server {
    listen 80;
    server_name web.skola.local;
    root /var/www/web;
    index index.html;
    location / {
        try_files $uri $uri/ =404;
    }
}`
        }
      },
      {
        id: 'sec-www2-5',
        title: '5. Reverse Proxy (Nginx), Caddy a HTTPS (TLS 1.3)',
        level: 1,
        content:
          'Aplikační backendy (Node.js :3000, Python :8000) vážeme pouze na `127.0.0.1` a před ně stavíme reverzní proxy (Nginx nebo Caddy). HTTPS (TLS 1.3) zajišťuje důvěrnost, integritu a ověření identity serveru X.509 certifikátem. Pro veřejné domény slouží ACME / Let’s Encrypt; pro školní `*.local` domény za NATem je nutné `tls internal` nebo interní CA.',
        code: {
          language: 'nginx',
          highlight_lines: '4,6,7,14,15',
          snippet: `# 1) Nginx Reverse Proxy (/etc/nginx/conf.d/app-proxy.conf)
server {
    listen 80;
    server_name app.skola.local;
    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}

# 2) Totéž v /etc/caddy/Caddyfile (pro školní .local s tls internal)
app.skola.local {
    tls internal
    reverse_proxy 127.0.0.1:3000
}`
        },
        callout: {
          type: 'exam',
          title: 'SELinux a 502 Bad Gateway u Reverse Proxy',
          content:
            'Pokud backend na 127.0.0.1:3000 přes curl funguje, ale Nginx vrací 502 Bad Gateway, povolte odchozí spojení webového serveru: sudo setsebool -P httpd_can_network_connect 1.'
        }
      }
    ],
    quiz_bank: [
      {
        id: 'q-www2-1',
        text: 'Analyzuj konfiguraci: ve VirtualHostu je výchozí AllowOverride None a student do složky webu vložil .htaccess s úmyslně neplatným řádkem "Nesmysl123". Jaký HTTP stavový kód server vrátí?',
        type: 'multiple_choice',
        code_snippet: {
          language: 'apache',
          code: '<Directory "/var/www/intranet">\n    AllowOverride None\n    Require all granted\n</Directory>'
        },
        options: [
          '200 OK — Apache soubor .htaccess při AllowOverride None vůbec nečte.',
          '500 Internal Server Error — syntaktická chyba v .htaccess shazuje web vždy.',
          '403 Forbidden — Apache zablokuje přístup do složky s neplatným .htaccess.',
          '404 Not Found — server nenajde cílovou stránku.'
        ],
        correct_index: 0,
        points: 2,
        feedback: 'Při AllowOverride None Apache soubory .htaccess zcela ignoruje, takže se syntaktická chyba neprojeví.'
      },
      {
        id: 'q-www2-2',
        text: 'Student přesunul web příkazem mv /home/student/web /var/www/intranet a nastavil chmod 755. Přesto Apache na AlmaLinuxu vrací 403 Forbidden. Jaký je správný diagnostický a opravný postup?',
        type: 'multiple_choice',
        options: [
          'Zkontrolovat kontext přes ls -Z (bude user_home_t) a opravit přes sudo restorecon -Rv /var/www/intranet.',
          'Nastavit chmod 777 na /var/www/intranet a restartovat firewalld.',
          'Přidat do httpd.conf direktivu AllowOverride All.',
          'Vypnout službu httpd a nainstalovat Nginx.'
        ],
        correct_index: 0,
        points: 2,
        feedback: 'Příkaz mv zachovává původní SELinux kontext user_home_t; restorecon obnoví správný httpd_sys_content_t.'
      },
      {
        id: 'q-www2-3',
        text: 'Analyzuj blok Nginx reverse proxy bez hlaviček proxy_set_header. Jakou IP adresu klienta uvidí Node.js aplikace v přístupovém logu?',
        type: 'short_answer',
        code_snippet: {
          language: 'nginx',
          code: 'location / {\n    proxy_pass http://127.0.0.1:3000;\n}'
        },
        correct_answer: '127.0.0.1',
        points: 2,
        feedback: 'Bez předání X-Real-IP / X-Forwarded-For vidí backend pouze zdrojovou IP samotného Nginxu na loopbacku (127.0.0.1).'
      },
      {
        id: 'q-www2-4',
        text: 'Která tvrzení platí pro provoz Nginxu a Caddy na AlmaLinuxu? (Vyber všechna správná)',
        type: 'multiple_select',
        options: [
          'Nginx nepoužívá .htaccess — pravidla jsou centrálně v /etc/nginx/conf.d/*.conf.',
          'Pro odchozí proxy_pass v Nginxu na AlmaLinuxu je nutné povolit SELinux boolean httpd_can_network_connect.',
          'Caddy pro neveřejnou doménu *.skola.local v učebně vyžaduje direktivu tls internal.',
          'Certbot dokáže bez problémů vystavit důvěryhodný Let’s Encrypt certifikát pro doménu intranet.skola.local za školním NATem.'
        ],
        correct_indices: [0, 1, 2],
        points: 2,
        feedback: 'Let’s Encrypt vyžaduje veřejnou doménu a ověření přes ACME — na neveřejné .local doméně selže.'
      },
      {
        id: 'q-www2-5',
        text: 'Hodnocení scénářů: vyber a stručně obhaj vhodný WWW server (Apache / Nginx / Caddy) pro: (A) školní WordPress vyžadující .htaccess, (B) vysokozátěžové Node.js API za proxy, (C) rychlou interní webovou aplikaci v labu s HTTPS bez Certbotu.',
        type: 'open_ended',
        correct_answer: '(A) Apache (httpd) kvůli podpoře .htaccess; (B) Nginx pro event-driven výkon, nízkou RAM a detailní ladění reverse proxy; (C) Caddy s tls internal pro minimální konfiguraci a automatické TLS.',
        points: 3,
        feedback: 'Hodnotí se věcné zdůvodnění volby (architektura, .htaccess, správa TLS) pro každý ze 3 scénářů.'
      }
    ],
    review_questions: [
      {
        id: 'q-www2-rev-1',
        question: 'Jaký je rozdíl mezi systemctl reload nginx a systemctl restart nginx, pokud je v konfiguraci zapomenutý středník?',
        answer: 'reload odmítne neplatnou konfiguraci a ponechá běžet starou verzi bez výpadku webu; restart službu ukončí a nepodaří se ji znovu nastartovat.',
        difficulty: 'hard',
        category: 'konfigurace'
      },
      {
        id: 'q-www2-rev-2',
        question: 'Proč ACME ověření (Let’s Encrypt / Certbot) selže pro školní doménu intranet.skola.local?',
        answer: 'Doména .local není veřejně registrovaná ani dosažitelná z internetu, takže validační servery Let’s Encrypt nemohou ověřit vlastnictví domény na portech 80/443.',
        difficulty: 'hard',
        category: 'teorie'
      },
      {
        id: 'q-www2-rev-3',
        question: 'Jak z terminálu otestujete konkrétní VirtualHost na IP 192.168.10.50 bez úpravy DNS?',
        answer: 'Příkazem curl -I -H "Host: moodle.skola.local" http://192.168.10.50.',
        difficulty: 'medium',
        category: 'kod'
      }
    ]
  }
};
