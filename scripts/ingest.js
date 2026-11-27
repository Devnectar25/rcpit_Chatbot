// Rebuilds the knowledge base from Excel files in docs/ or docs/data/
// Usage:
//   npm run ingest                     (auto-scans all .xlsx/.xls in docs/ and docs/data/)
//   npm run ingest -- docs/data/rcpit_scraped_data.xlsx
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const XLSX = require('xlsx');
const { embedTexts } = require('../api/_lib/llm');

const ROOT_DIR = path.join(__dirname, '..');
const DEFAULT_DOCS_DIR = path.join(ROOT_DIR, 'docs');
const DEFAULT_DOCS_DATA_DIR = path.join(ROOT_DIR, 'docs', 'data');
const DATA_DIR = path.join(ROOT_DIR, 'data');
const DEFAULT_SITE_URL = 'https://www.rcpit.ac.in/';
const MAX_CHARS = 3200;
const OVERLAP = 250;

function normalize(val) {
  return val === undefined || val === null ? '' : String(val).trim();
}

function findKey(row, ...candidates) {
  const keys = Object.keys(row);
  for (const c of candidates) {
    const found = keys.find(k => k.trim().toLowerCase() === c.toLowerCase());
    if (found) return row[found];
  }
  return undefined;
}

function makeDoc({ docType, headerPrefix = '', text, source, sheetName, rowId, category, pageTitle, section = '', url = DEFAULT_SITE_URL, department = 'N/A' }) {
  return {
    doc_type: docType,
    headerPrefix,
    text,
    metadata: {
      source,
      sheet_name: sheetName,
      row_id: rowId,
      category: category || sheetName,
      page_title: pageTitle || sheetName,
      section,
      url: url || DEFAULT_SITE_URL,
      department,
      doc_type: docType
    }
  };
}

// Synthesize aggregate overview documents for structured sheets so broad/list queries
// retrieve complete summaries within top-K chunks.
function buildSheetSummaries(fileName, sheetName, docs, rawRows) {
  const summaries = [];
  const lowerSheet = sheetName.toLowerCase();

  if (lowerSheet.includes('faculty_directory')) {
    const byDept = new Map();
    for (const r of rawRows) {
      const dept = normalize(findKey(r, 'Department'));
      const name = normalize(findKey(r, 'Faculty Name'));
      if (!dept || !name) continue;
      if (!byDept.has(dept)) byDept.set(dept, { url: normalize(findKey(r, 'Page URL', 'URL')) || DEFAULT_SITE_URL, members: [] });
      byDept.get(dept).members.push({
        name,
        designation: normalize(findKey(r, 'Designation')),
        qualification: normalize(findKey(r, 'Qualification')),
        experience: normalize(findKey(r, 'Experience')),
        spec: normalize(findKey(r, 'Area of Specialization')),
        email: normalize(findKey(r, 'Email'))
      });
    }

    let idx = 1;
    for (const [dept, info] of byDept.entries()) {
      const lines = info.members.map((m, i) => {
        const details = [m.designation, m.qualification, m.experience ? `Exp: ${m.experience}` : '', m.spec ? `Spec: ${m.spec}` : '', m.email].filter(Boolean).join(' | ');
        return `${i + 1}. ${m.name}${details ? ` (${details})` : ''}`;
      });
      const text = `RCPIT Faculty Roster - ${dept} (Total: ${info.members.length} faculty members)\nURL: ${info.url}\n${lines.join('\n')}`;
      summaries.push(makeDoc({
        docType: 'faculty_summary',
        headerPrefix: `RCPIT Faculty Roster - ${dept}\n`,
        text,
        source: fileName,
        sheetName,
        rowId: `summary_dept_${idx++}`,
        category: 'Faculty Directory',
        pageTitle: `${dept} - Faculty Roster`,
        section: dept,
        url: info.url,
        department: dept
      }));
    }
  } else if (lowerSheet.includes('student_placement_records')) {
    const byBranch = new Map();
    const byCompany = new Map();
    let totalPlaced = 0;

    for (const r of rawRows) {
      const student = normalize(findKey(r, 'Student Name'));
      const branch = normalize(findKey(r, 'Branch / Department', 'Branch', 'Department'));
      const company = normalize(findKey(r, 'Recruiter Company / Offer', 'Recruiter', 'Company'));
      if (!student && !company) continue;
      totalPlaced++;

      // Filter out malformed rows where company ended up in branch column
      const validBranch = branch && !['capgemini', 'kpit', 'marketing mantra'].includes(branch.toLowerCase());
      const branchKey = validBranch ? branch.replace(/\s+/g, ' ').trim() : 'Other / Uncategorized';

      if (!byBranch.has(branchKey)) byBranch.set(branchKey, { count: 0, companies: new Map() });
      const bEntry = byBranch.get(branchKey);
      bEntry.count++;
      if (company) {
        bEntry.companies.set(company, (bEntry.companies.get(company) || 0) + 1);
        byCompany.set(company, (byCompany.get(company) || 0) + 1);
      }
    }

    const placementUrl = 'https://www.rcpit.ac.in/placement-records';
    const branchLines = [...byBranch.entries()]
      .sort((a, b) => b[1].count - a[1].count)
      .map(([b, info]) => `- ${b}: ${info.count} student placement records`);
    const topCompanies = [...byCompany.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 35)
      .map(([c, cnt]) => `${c} (${cnt})`);

    summaries.push(makeDoc({
      docType: 'placement_summary',
      headerPrefix: 'RCPIT Student Placement Records Summary\n',
      text: `RCPIT Student Placement Records Summary\nTotal Placement Records: ${totalPlaced} across ${byCompany.size} recruiters\nURL: ${placementUrl}\n\nBranch-wise Placement Counts:\n${branchLines.join('\n')}\n\nTop Recruiting Companies (with offer counts):\n${topCompanies.join(', ')}`,
      source: fileName,
      sheetName,
      rowId: 'summary_overall',
      category: 'Placements',
      pageTitle: 'RCPIT Placement Records Summary',
      section: 'Overall Placement Statistics',
      url: placementUrl
    }));

    let bIdx = 1;
    for (const [branch, info] of byBranch.entries()) {
      if (branch === 'Other / Uncategorized') continue;
      const topBranchRecruiters = [...info.companies.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 40)
        .map(([c, cnt]) => `${c} (${cnt})`);
      summaries.push(makeDoc({
        docType: 'placement_summary',
        headerPrefix: `RCPIT Branch Placement Summary - ${branch}\n`,
        text: `RCPIT Branch Placement Summary - ${branch}\nTotal Placed Student Records: ${info.count}\nTotal Recruiters: ${info.companies.size}\nURL: ${placementUrl}\nTop Recruiters for ${branch}: ${topBranchRecruiters.join(', ')}`,
        source: fileName,
        sheetName,
        rowId: `summary_branch_${bIdx++}`,
        category: 'Placements',
        pageTitle: `${branch} Placement Summary`,
        section: branch,
        url: placementUrl,
        department: branch
      }));
    }

    // Group individual student records by Branch in batches of 25 students so every student
    // stays searchable without bloating the index with hundreds of tiny chunks.
    const byBranchRows = new Map();
    for (const r of rawRows) {
      const student = normalize(findKey(r, 'Student Name'));
      const branch = normalize(findKey(r, 'Branch / Department', 'Branch', 'Department')).replace(/\s+/g, ' ').trim() || 'Engineering';
      const company = normalize(findKey(r, 'Recruiter Company / Offer', 'Recruiter', 'Company')) || 'Recruiter';
      const city = normalize(findKey(r, 'Native Place / City', 'City'));
      if (!student) continue;
      if (!byBranchRows.has(branch)) byBranchRows.set(branch, []);
      byBranchRows.get(branch).push(`${student} — ${company}${city ? ` (${city})` : ''}`);
    }

    let gIdx = 1;
    const GROUP_SIZE = 35;
    for (const [branch, entries] of byBranchRows.entries()) {
      for (let i = 0; i < entries.length; i += GROUP_SIZE) {
        const slice = entries.slice(i, i + GROUP_SIZE);
        summaries.push(makeDoc({
          docType: 'placement_group',
          headerPrefix: `RCPIT Placed Students — ${branch}\n`,
          text: `RCPIT Placed Students — ${branch} (Batch ${Math.floor(i / GROUP_SIZE) + 1})\nURL: ${placementUrl}\n${slice.join('\n')}`,
          source: fileName,
          sheetName,
          rowId: `group_${gIdx++}`,
          category: 'Student Placements',
          pageTitle: `${branch} Placed Students`,
          section: branch,
          url: placementUrl,
          department: branch
        }));
      }
    }
  } else if (lowerSheet.includes('courses_and_intake')) {
    const lines = rawRows.map((r, i) => {
      const level = normalize(findKey(r, 'Program Level'));
      const name = normalize(findKey(r, 'Course / Branch Name'));
      const intake = normalize(findKey(r, 'Intake Capacity'));
      const dur = normalize(findKey(r, 'Duration'));
      const elig = normalize(findKey(r, 'Eligibility Summary'));
      const hon = normalize(findKey(r, 'Honours Specializations'));
      return `${i + 1}. [${level}] ${name} — Intake: ${intake}, Duration: ${dur}. Eligibility: ${elig}.${hon ? ` Honours: ${hon}.` : ''}`;
    });
    summaries.push(makeDoc({
      docType: 'courses_summary',
      headerPrefix: 'RCPIT Courses, Programs and Intake Capacity Overview\n',
      text: `RCPIT Courses, Programs and Intake Capacity Overview\nURL: https://www.rcpit.ac.in/program-and-courses\n${lines.join('\n')}`,
      source: fileName,
      sheetName,
      rowId: 'summary_courses',
      category: 'Courses & Intake',
      pageTitle: 'RCPIT Courses & Intake Capacity',
      section: 'All Programs',
      url: 'https://www.rcpit.ac.in/program-and-courses'
    }));
  } else if (lowerSheet.includes('fee_and_hostel_structure')) {
    const lines = rawRows.map((r, i) => {
      const part = normalize(findKey(r, 'Particulars / Category'));
      const tuition = normalize(findKey(r, 'Tuition Fee (₹)'));
      const dev = normalize(findKey(r, 'Development Fee (₹)'));
      const total = normalize(findKey(r, 'Total College Fee (₹)'));
      const hostel = normalize(findKey(r, 'Hostel Fee (₹)'));
      const sec = normalize(findKey(r, 'Security Deposit (₹)'));
      const notes = normalize(findKey(r, 'Notes / Concessions'));
      return `${i + 1}. ${part}: Tuition ₹${tuition}, Development ₹${dev}, Total College Fee ₹${total}, Hostel Fee ₹${hostel}, Security Deposit ₹${sec}. ${notes}`;
    });
    summaries.push(makeDoc({
      docType: 'fee_summary',
      headerPrefix: 'RCPIT Fee and Hostel Structure Overview\n',
      text: `RCPIT Fee and Hostel Structure Overview\nURL: https://www.rcpit.ac.in/fee-structure\n${lines.join('\n')}`,
      source: fileName,
      sheetName,
      rowId: 'summary_fees',
      category: 'Fees & Hostels',
      pageTitle: 'RCPIT Fee & Hostel Structure',
      section: 'Fee Overview',
      url: 'https://www.rcpit.ac.in/fee-structure'
    }));
  } else if (lowerSheet.includes('placement_highlights')) {
    const lines = rawRows.map((r, i) => {
      const type = normalize(findKey(r, 'Record Type'));
      const comp = normalize(findKey(r, 'Company / Metric'));
      const pkg = normalize(findKey(r, 'Package / Details'));
      const br = normalize(findKey(r, 'Branch / Eligibility'));
      return `${i + 1}. ${type} — ${comp}: ${pkg} (${br})`;
    });
    summaries.push(makeDoc({
      docType: 'placement_highlights_summary',
      headerPrefix: 'RCPIT Placement Highlights & Salary Packages\n',
      text: `RCPIT Placement Highlights & Salary Packages\nURL: https://www.rcpit.ac.in/about-placement-cell\n${lines.join('\n')}`,
      source: fileName,
      sheetName,
      rowId: 'summary_highlights',
      category: 'Placement Highlights',
      pageTitle: 'RCPIT Placement Highlights',
      section: 'Packages & Recruiters',
      url: 'https://www.rcpit.ac.in/about-placement-cell'
    }));
  } else if (lowerSheet.includes('contacts_and_helplines')) {
    const lines = rawRows.map((r, i) => {
      const office = normalize(findKey(r, 'Office / Designation'));
      const person = normalize(findKey(r, 'Person Name'));
      const phone = normalize(findKey(r, 'Contact Number'));
      const email = normalize(findKey(r, 'Email Address'));
      const loc = normalize(findKey(r, 'Campus Location'));
      return `${i + 1}. ${office}: ${person} | Phone: ${phone} | Email: ${email} | Location: ${loc}`;
    });
    summaries.push(makeDoc({
      docType: 'contacts_summary',
      headerPrefix: 'RCPIT Official Contacts, HODs and Helplines\n',
      text: `RCPIT Official Contacts, HODs and Helplines\nURL: https://www.rcpit.ac.in/contact\n${lines.join('\n')}`,
      source: fileName,
      sheetName,
      rowId: 'summary_contacts',
      category: 'Contacts & Helplines',
      pageTitle: 'RCPIT Contacts & Helplines',
      section: 'Directory',
      url: 'https://www.rcpit.ac.in/contact'
    }));
  }

  return summaries;
}

// Parses an individual workbook into standardized document objects
function parseWorkbook(filePath) {
  const fileName = path.basename(filePath);
  const workbook = XLSX.readFile(filePath);
  const docs = [];

  const seenScrapedContent = new Set();

  for (const sheetName of workbook.SheetNames) {
    const rows = XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], { defval: '', raw: false });
    if (!rows.length) continue;

    const sheetDocs = [];
    for (const rawRow of rows) {
      const row = {};
      for (const [key, val] of Object.entries(rawRow)) row[String(key).trim()] = val;
      const rowId = rawRow.__rowNum__ !== undefined ? rawRow.__rowNum__ + 1 : sheetDocs.length + 1;

      const questionVal = findKey(row, 'Question', 'Query', 'Prompt');
      const answerVal = findKey(row, 'Answer', 'Response');
      const contentTextVal = findKey(row, 'Content Text', 'Content_Text', 'Content');
      const facultyNameVal = findKey(row, 'Faculty Name');
      const studentNameVal = findKey(row, 'Student Name');

      if (questionVal !== undefined && answerVal !== undefined) {
        // Q&A document format (Q&A_Knowledge_Base)
        const question = normalize(questionVal);
        const answer = normalize(answerVal);
        if (!question && !answer) continue;

        const category = normalize(findKey(row, 'Category', 'Category/Department')) || sheetName;
        const subcategory = normalize(findKey(row, 'Subcategory'));
        const keywords = normalize(findKey(row, 'Keywords'));
        const pageTitle = normalize(findKey(row, 'Source Page', 'Source_Page', 'Page Title', 'Page_Title'));
        const url = normalize(findKey(row, 'Source URL', 'Source_URL', 'Page URL', 'Page_URL', 'URL')) || DEFAULT_SITE_URL;
        const department = normalize(findKey(row, 'Department')) || 'N/A';

        let text = `Question: ${question}\nAnswer: ${answer}`;
        if (category && category !== 'Sheet1') text += `\nCategory: ${category}`;
        if (subcategory) text += `\nSubcategory: ${subcategory}`;
        if (keywords) text += `\nKeywords: ${keywords}`;
        if (pageTitle) text += `\nSource Page: ${pageTitle}`;
        if (url) text += `\nURL: ${url}`;

        sheetDocs.push(makeDoc({
          docType: 'qa',
          headerPrefix: `Question: ${question}\n`,
          text,
          source: fileName,
          sheetName,
          rowId,
          category: category || 'General',
          pageTitle: pageTitle || 'RCPIT FAQ',
          section: subcategory,
          url,
          department
        }));
      } else if (contentTextVal !== undefined) {
        // Scraped web page format (Scraped_Website_Data)
        const content = normalize(contentTextVal);
        if (!content) continue;
        const contentKey = content.toLowerCase();
        if (seenScrapedContent.has(contentKey)) continue;
        seenScrapedContent.add(contentKey);

        const pageTitle = normalize(findKey(row, 'Page Title', 'Page_Title', 'Title')) || sheetName;
        const section = normalize(findKey(row, 'Section Heading', 'Section_Heading', 'Heading'));
        const category = normalize(findKey(row, 'Category')) || pageTitle;
        const url = normalize(findKey(row, 'Page URL', 'Page_URL', 'URL', 'Source URL')) || DEFAULT_SITE_URL;

        let text = `RCPIT Page: ${pageTitle}`;
        if (section) text += `\nSection: ${section}`;
        if (category && category !== pageTitle) text += `\nCategory: ${category}`;
        if (url) text += `\nURL: ${url}`;
        text += `\nContent: ${content}`;

        const headerPrefix = `RCPIT Page: ${pageTitle}${section ? ' - ' + section : ''}\n`;

        sheetDocs.push(makeDoc({
          docType: 'scraped_page',
          headerPrefix,
          text,
          source: fileName,
          sheetName,
          rowId,
          category,
          pageTitle,
          section,
          url
        }));
      } else if (facultyNameVal !== undefined) {
        // Faculty Directory rows are grouped cleanly by Department in buildSheetSummaries
        continue;
      } else if (studentNameVal !== undefined) {
        // Student Placement Records are grouped by Branch + Recruiter in buildSheetSummaries
        // so individual names, branches, recruiters, and cities remain searchable without
        // bloating the index with 1,800+ single-line chunks.
        continue;
      } else {
        // Structured / Generic tabular format (Courses_and_Intake, Fee_and_Hostel_Structure, Placement_Highlights, Contacts_and_Helplines, etc.)
        const url = normalize(findKey(row, 'Source URL', 'Source_URL', 'Page URL', 'Page_URL', 'URL')) || DEFAULT_SITE_URL;
        const titleHint = normalize(findKey(row, 'Course / Branch Name', 'Particulars / Category', 'Company / Metric', 'Office / Designation', 'Title')) || sheetName;
        const lines = Object.entries(row)
          .filter(([col, val]) => normalize(val) && col.toLowerCase() !== 'content length' && col !== '__rowNum__')
          .map(([col, val]) => `${col}: ${normalize(val)}`);
        const text = lines.join('\n');
        if (!text.trim()) continue;

        sheetDocs.push(makeDoc({
          docType: 'structured',
          headerPrefix: `${sheetName.replace(/_/g, ' ')}: ${titleHint}\n`,
          text,
          source: fileName,
          sheetName,
          rowId,
          category: sheetName.replace(/_/g, ' '),
          pageTitle: `${sheetName.replace(/_/g, ' ')} - ${titleHint}`,
          section: sheetName.replace(/_/g, ' '),
          url
        }));
      }
    }

    const summaryDocs = buildSheetSummaries(fileName, sheetName, sheetDocs, rows);
    docs.push(...sheetDocs, ...summaryDocs);
  }
  return docs;
}

// Splits long documents into overlapping chunks, maintaining header context across chunks
function chunkDocument(doc) {
  const { text, metadata, headerPrefix = '' } = doc;
  const maxChars = MAX_CHARS;
  if (text.length <= maxChars) {
    return [{ text, metadata: { ...metadata, chunk_index: 0, total_chunks: 1, char_length: text.length } }];
  }

  const lines = text.split('\n');
  let tableHeader = '';
  for (let i = 0; i < lines.length - 1; i++) {
    if (lines[i].trim().startsWith('|') && lines[i + 1].trim().startsWith('|---')) {
      tableHeader = lines[i].trim() + '\n' + lines[i + 1].trim() + '\n';
      break;
    }
  }

  const chunks = [];
  let start = 0;
  while (start < text.length) {
    let end = start + maxChars;
    let chunkText = text.slice(start, end);

    if (end < text.length) {
      const lastDoubleNewline = chunkText.lastIndexOf('\n\n');
      if (lastDoubleNewline > maxChars * 0.5) {
        end = start + lastDoubleNewline + 2;
        chunkText = text.slice(start, end);
      } else {
        const lastNewline = chunkText.lastIndexOf('\n');
        if (lastNewline > maxChars * 0.55) {
          end = start + lastNewline + 1;
          chunkText = text.slice(start, end);
        } else {
          const lastSentence = Math.max(
            chunkText.lastIndexOf('. '),
            chunkText.lastIndexOf('? '),
            chunkText.lastIndexOf('! ')
          );
          if (lastSentence > maxChars * 0.6) {
            end = start + lastSentence + 2;
            chunkText = text.slice(start, end);
          } else {
            const lastSpace = chunkText.lastIndexOf(' ');
            if (lastSpace > maxChars * 0.6) {
              end = start + lastSpace + 1;
              chunkText = text.slice(start, end);
            }
          }
        }
      }
    }

    let fullText = chunkText.trim();
    if (start > 0) {
      if (tableHeader && fullText.startsWith('|') && !fullText.startsWith(tableHeader.trim())) {
        fullText = tableHeader + fullText;
      }
      if (headerPrefix && !fullText.startsWith(headerPrefix)) {
        fullText = headerPrefix + fullText;
      }
    }

    chunks.push({ text: fullText, metadata: { ...metadata, chunk_index: chunks.length } });
    if (end >= text.length) break;
    start = end - OVERLAP;
  }

  for (const c of chunks) {
    c.metadata.total_chunks = chunks.length;
    c.metadata.char_length = c.text.length;
  }
  return chunks;
}

// Automated Pre-Ingest URL Health Checker (sampled to verify network and endpoints)
async function checkLinkHealth(docs) {
  const allUrls = [...new Set(docs.map(d => d.metadata && d.metadata.url).filter(Boolean))];
  if (!allUrls.length) return;

  const sampleUrls = allUrls.slice(0, 15);
  console.log(`\n🔍 [Link Health] Verifying sample of ${sampleUrls.length} citation URLs...`);
  let validCount = 0;

  for (const url of sampleUrls) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3500);
      const res = await fetch(url, {
        method: 'GET',
        signal: controller.signal,
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) RCPITBot/2.0' }
      }).catch(() => null);
      clearTimeout(timeout);
      if (res && res.status >= 200 && res.status < 400) {
        validCount++;
      }
    } catch { }
  }

  console.log(`  ✓ ${validCount}/${sampleUrls.length} sampled URLs active & verified.`);
}

function chunkId(meta) {
  const source = String(meta.source || 'unknown').replace(/[\s.]+/g, '_');
  const sheet = String(meta.sheet_name || 'sheet').replace(/[\s.]+/g, '_');
  return `doc_${source}_${sheet}_row_${meta.row_id}_chunk_${meta.chunk_index}`;
}

// Collect all Excel files from arguments or docs/ and docs/data folders
function resolveTargetFiles(args) {
  const defaultDirs = [
    DEFAULT_DOCS_DATA_DIR,
    DEFAULT_DOCS_DIR
  ];
  const targets = args.length ? args : defaultDirs;
  const filePaths = [];

  function collectFromDir(dir) {
    if (!fs.existsSync(dir)) return;
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const ent of entries) {
      const fullPath = path.join(dir, ent.name);
      if (ent.isDirectory()) {
        collectFromDir(fullPath);
      } else if (ent.isFile() && !ent.name.startsWith('~$') && (ent.name.endsWith('.xlsx') || ent.name.endsWith('.xls'))) {
        filePaths.push(fullPath);
      }
    }
  }

  for (const target of targets) {
    const resolved = path.isAbsolute(target) ? target : path.resolve(process.cwd(), target);
    if (!fs.existsSync(resolved)) continue;
    const stat = fs.statSync(resolved);
    if (stat.isDirectory()) {
      collectFromDir(resolved);
    } else if (stat.isFile() && (resolved.endsWith('.xlsx') || resolved.endsWith('.xls'))) {
      filePaths.push(resolved);
    }
  }

  return [...new Set(filePaths)];
}

async function main() {
  const rawArgs = process.argv.slice(2);
  const freshMode = rawArgs.includes('--fresh');
  const args = rawArgs.filter(a => a !== '--fresh');
  const files = resolveTargetFiles(args);

  if (!files.length) {
    console.error('No Excel files found to ingest. Place .xlsx files in docs/ or docs/data/.');
    process.exit(1);
  }

  console.log(`Found ${files.length} Excel file(s) for ingestion:`);
  files.forEach(f => console.log(`  - ${path.basename(f)}`));

  const allDocs = [];
  for (const file of files) {
    const docs = parseWorkbook(file);
    console.log(`  Parsed ${docs.length} entries from ${path.basename(file)}`);
    allDocs.push(...docs);
  }

  const chunks = allDocs.flatMap(chunkDocument);
  if (!chunks.length) {
    console.error('No valid content found across the Excel files.');
    process.exit(1);
  }

  // Pre-ingest link health verification
  await checkLinkHealth(allDocs);

  const EMBED_CACHE_FILE = path.join(DATA_DIR, 'embed_cache.json');
  let embedCache = {};
  if (!freshMode && fs.existsSync(EMBED_CACHE_FILE)) {
    try {
      embedCache = JSON.parse(fs.readFileSync(EMBED_CACHE_FILE, 'utf8'));
      console.log(`Loaded ${Object.keys(embedCache).length} cached embeddings from disk.`);
    } catch { embedCache = {}; }
  } else if (freshMode) {
    console.log('Fresh mode enabled: ignoring any previous embed_cache.json.');
  }

  function hash(str) {
    return crypto.createHash('sha256').update(str).digest('hex');
  }

  const missingTexts = [];
  const missingIndices = [];
  const embeddings = new Array(chunks.length);
  const activeEmbedCache = {};

  for (let i = 0; i < chunks.length; i++) {
    const h = hash(chunks[i].text);
    if (embedCache[h]) {
      embeddings[i] = embedCache[h];
      activeEmbedCache[h] = embedCache[h];
    } else {
      missingTexts.push(chunks[i].text);
      missingIndices.push(i);
    }
  }

  if (missingTexts.length > 0) {
    console.log(`Generating embeddings for ${missingTexts.length} new chunks (${chunks.length - missingTexts.length} retrieved from cache)...`);
    const BATCH_SIZE = 20;
    const totalBatches = Math.ceil(missingTexts.length / BATCH_SIZE);
    for (let b = 0; b < missingTexts.length; b += BATCH_SIZE) {
      const batchTexts = missingTexts.slice(b, b + BATCH_SIZE);
      const batchIndices = missingIndices.slice(b, b + BATCH_SIZE);
      const batchNum = Math.floor(b / BATCH_SIZE) + 1;
      console.log(`  Embedding batch ${batchNum} of ${totalBatches} (${batchTexts.length} texts)...`);
      if (b > 0) await new Promise(r => setTimeout(r, 1200));
      const batchEmbs = await embedTexts(batchTexts, BATCH_SIZE);
      for (let j = 0; j < batchIndices.length; j++) {
        const idx = batchIndices[j];
        const emb = batchEmbs[j];
        embeddings[idx] = emb;
        activeEmbedCache[hash(chunks[idx].text)] = emb;
      }
      fs.mkdirSync(DATA_DIR, { recursive: true });
      fs.writeFileSync(EMBED_CACHE_FILE + '.tmp', JSON.stringify(activeEmbedCache));
      fs.renameSync(EMBED_CACHE_FILE + '.tmp', EMBED_CACHE_FILE);
    }
  } else {
    console.log(`All ${chunks.length} embeddings retrieved from disk cache! Pruning stale entries...`);
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(EMBED_CACHE_FILE + '.tmp', JSON.stringify(activeEmbedCache));
    fs.renameSync(EMBED_CACHE_FILE + '.tmp', EMBED_CACHE_FILE);
  }

  const dim = embeddings[0].length;
  const vectors = new Float32Array(chunks.length * dim);
  embeddings.forEach((emb, i) => vectors.set(emb, i * dim));

  const meta = {
    mtime: Date.now(),
    count: chunks.length,
    dim,
    embedding_provider: require('../api/_lib/llm').getEmbeddingProvider(),
    sources: files.map(f => path.basename(f)),
    items: chunks.map(c => ({ id: chunkId(c.metadata), text: c.text, metadata: c.metadata }))
  };

  fs.mkdirSync(DATA_DIR, { recursive: true });
  const binPath = path.join(DATA_DIR, 'vector_cache.bin');
  const metaPath = path.join(DATA_DIR, 'vector_meta.json');

  fs.writeFileSync(binPath + '.tmp', Buffer.from(vectors.buffer));
  fs.writeFileSync(metaPath + '.tmp', JSON.stringify(meta, null, 2));
  fs.renameSync(binPath + '.tmp', binPath);
  fs.renameSync(metaPath + '.tmp', metaPath);

  const binSizeMb = (fs.statSync(binPath).size / (1024 * 1024)).toFixed(2);
  console.log(`\nSuccessfully built R. C. Patel Institute of Technology (RCPIT) Knowledge Base:`);
  console.log(`  - Chunks: ${chunks.length}`);
  console.log(`  - Dimensions: ${dim}`);
  console.log(`  - Vector cache: ${binPath} (${binSizeMb} MB)`);
  console.log(`  - Metadata: ${metaPath}`);

  // Flush Redis cache to invalidate outdated cached responses
  try {
    const redisCache = require('../api/_lib/redisCache');
    await redisCache.flush();
  } catch { }
}

main().catch(err => {
  console.error('Ingestion failed:', err.message);
  process.exit(1);
});
