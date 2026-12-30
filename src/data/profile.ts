import studio from "./studio.json";
// Public profile curated from the supplied CV. Keep employer/client names,
// internal systems, asset counts, vulnerability details and private contact data out.
export const profile = {
  "zh-CN": {
    intro: studio["zh-CN"].about,
    education: [
      {
        shortTitle: "香港教育大学",
        start: "2026.09",
        date: "2026.09 — 2027.07",
        title: "香港教育大学",
        body: "应用数据科学理学硕士 · 全日制在读",
      },
    ],
    experience: [
      {
        shortTitle: "安全运营",
        start: "2026.01",
        date: "2026.01 — 2026.08",
        title: "信息安全运营工程师",
        place: "汽车制造企业",
        body: "负责终端安全运营与服务器安全支持，协调生产、IT 与维护团队推进安全升级。参与跨国团队的日常沟通和安全审计支持，兼顾安全要求与生产连续性。",
      },
      {
        shortTitle: "渗透测试",
        start: "2025.06",
        date: "2025.06 — 2025.08",
        title: "渗透测试工程师",
        place: "通讯/互联网",
        body: "开展 Web 平台安全评估和手工测试，检查认证流程与业务逻辑，向开发团队提供修复建议并跟进复测。",
      },
      {
        shortTitle: "安全服务",
        start: "2023.06",
        date: "2023.06 — 2023.09",
        title: "网络安全服务工程师 · 实习",
        place: "网络安全服务企业",
        body: "参与安全评估、应急响应与防护保障，跟进终端漏洞修复和系统加固，与项目团队协作完成整改。",
      },
      {
        shortTitle: "网络运维",
        start: "2022.12",
        date: "2022.12 — 2023.05",
        title: "网络运维工程师",
        place: "能源行业企业",
        body: "维护网络与安全设备，开展基线检查、网络流量分析和防火墙策略优化，参与网络升级与 SDN 试点。",
      },
    ],
    research:
      "我正在把安全运营中形成的问题意识带到数据科学学习里，使用 Python 探索网络流量、异常检测与 AI 的实际应用；同时学习 TypeScript，继续完善自己的软件开发能力。",
    skills: [
      {
        title: "网络与基础设施",
        body: "MPLS / BGP、VLAN、园区网络、SDN 与防火墙策略。",
      },
      {
        title: "安全评估与运营",
        body: "渗透测试、漏洞修复、终端防护、入侵检测与安全事件分析。",
      },
      {
        title: "数据与开发",
        body: "Python、Shell、网络流量分析；正在学习 TypeScript、应用数据科学与 Web3。",
      },
    ],
    outside:
      "工作和学习之外，我喜欢摄影、旅行、徒步与跑步。这里也放着读过的书、看过的电影，以及值得留下来的日常。",
  },
  en: {
    intro: studio["en"].about,
    education: [
      {
        shortTitle: "EdUHK",
        start: "Sep 2026",
        date: "Sep 2026 — 2027 (expected)",
        title: "The Education University of Hong Kong",
        body: "MSc in Applied Data Science · Full-time student",
      },
    ],
    experience: [
      {
        shortTitle: "Security ops",
        start: "Jan 2026",
        date: "Jan — Aug 2026",
        title: "Information Security Operations Engineer",
        place: "Automotive manufacturing",
        body: "Managed endpoint security and supported server protection. Coordinated security upgrades with production, IT and maintenance teams, worked with international colleagues and supported security audits while maintaining production continuity.",
      },
      {
        shortTitle: "Pen testing",
        start: "Jun 2025",
        date: "Jun — Aug 2025",
        title: "Penetration Testing Engineer",
        place: "Technology training",
        body: "Assessed web platforms through manual testing and reviews of authentication and business logic. Provided remediation guidance and worked with developers to verify fixes.",
      },
      {
        shortTitle: "Security",
        start: "Jun 2023",
        date: "Jun — Sep 2023",
        title: "Cybersecurity Service Engineer · Intern",
        place: "Cybersecurity services",
        body: "Contributed to security assessments, incident response and protective operations. Followed through on endpoint vulnerability remediation and system hardening with project teams.",
      },
      {
        shortTitle: "Networks",
        start: "Dec 2022",
        date: "Dec 2022 — May 2023",
        title: "Network Operations Engineer",
        place: "Energy sector",
        body: "Maintained network and security infrastructure, reviewed baselines, analysed traffic and improved firewall policies. Took part in network upgrades and an SDN pilot.",
      },
    ],
    research:
      "I’m bringing the problem-solving habits of security operations into data science, using Python to explore network traffic, anomaly detection and practical applications of AI. I’m also learning TypeScript and building a stronger foundation in software development.",
    skills: [
      {
        title: "Networks & infrastructure",
        body: "MPLS / BGP, VLANs, campus networks, SDN and firewall policies.",
      },
      {
        title: "Security assessment & operations",
        body: "Penetration testing, vulnerability remediation, endpoint protection, intrusion detection and incident analysis.",
      },
      {
        title: "Data & development",
        body: "Python, Shell and network traffic analysis. Currently learning TypeScript, Applied Data Science and Web3.",
      },
    ],
    outside:
      "Away from work and study, I enjoy photography, travel, hiking and running. This site also keeps the books, films and everyday moments I want to remember.",
  },
};
export const qualifications = [
  { year: "2025", name: "CCIE · Enterprise Infrastructure" },
  { year: "2022", name: "CISP-PTE · Penetration Testing" },
  { year: "2022", name: "HCIP · Datacom, Advanced Routing & Switching" },
];
