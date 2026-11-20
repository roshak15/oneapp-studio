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
  }
};
