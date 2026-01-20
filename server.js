// server.js
const express = require('express');
const axios = require('axios');
const sqlite3 = require('sqlite3').verbose();
const Anthropic = require('@anthropic-ai/sdk');
require('dotenv').config();

const app = express();
app.use(express.json());

// Initialize SQLite database
const db = new sqlite3.Database('./issues.db', (err) => {
  if (err) {
    console.error('Database opening error:', err);
  } else {
    console.log('Database connected successfully');
  }
});

// Create tables
db.run(`
  CREATE TABLE IF NOT EXISTS issues (
    id INTEGER PRIMARY KEY,
    repo TEXT NOT NULL,
    title TEXT,
    body TEXT,
    html_url TEXT,
    created_at TEXT,
    cached_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )
`);

db.run(`
  CREATE INDEX IF NOT EXISTS idx_repo ON issues(repo)
`);

// Initialize Anthropic client
const anthropic = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY,
});

// POST /scan endpoint
app.post('/scan', async (req, res) => {
  const { repo } = req.body;

  if (!repo || !repo.includes('/')) {
    return res.status(400).json({ 
      error: 'Invalid repo format. Use "owner/repository-name"' 
    });
  }

  try {
    console.log(`Scanning repository: ${repo}`);
    
    // Fetch open issues from GitHub
    const response = await axios.get(
      `https://api.github.com/repos/${repo}/issues`,
      {
        params: {
          state: 'open',
          per_page: 100
        },
        headers: {
          'Accept': 'application/vnd.github.v3+json',
          'User-Agent': 'GitHub-Issue-Analyzer'
        }
      }
    );

    // Filter out pull requests (GitHub API returns both issues and PRs)
    const issues = response.data.filter(issue => !issue.pull_request);
    console.log(`Found ${issues.length} open issues`);

    // Clear existing issues for this repo
    await new Promise((resolve, reject) => {
      db.run('DELETE FROM issues WHERE repo = ?', [repo], (err) => {
        if (err) reject(err);
        else resolve();
      });
    });

    // Insert new issues
    const stmt = db.prepare(`
      INSERT INTO issues (id, repo, title, body, html_url, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    let cached = 0;
    for (const issue of issues) {
      await new Promise((resolve, reject) => {
        stmt.run(
          issue.id,
          repo,
          issue.title,
          issue.body || '',
          issue.html_url,
          issue.created_at,
          (err) => {
            if (err) reject(err);
            else {
              cached++;
              resolve();
            }
          }
        );
      });
    }

    stmt.finalize();
    console.log(`Cached ${cached} issues successfully`);

    res.json({
      repo,
      issues_fetched: issues.length,
      cached_successfully: true
    });

  } catch (error) {
    console.error('Scan error:', error.message);
    res.status(500).json({
      error: 'Failed to scan repository',
      details: error.message
    });
  }
});

// POST /analyze endpoint
app.post('/analyze', async (req, res) => {
  const { repo, prompt } = req.body;

  if (!repo || !prompt) {
    return res.status(400).json({
      error: 'Both "repo" and "prompt" are required'
    });
  }

  try {
    console.log(`Analyzing issues for: ${repo}`);
    
    // Retrieve cached issues
    const issues = await new Promise((resolve, reject) => {
      db.all(
        'SELECT id, title, body, html_url, created_at FROM issues WHERE repo = ?',
        [repo],
        (err, rows) => {
          if (err) reject(err);
          else resolve(rows);
        }
      );
    });

    if (issues.length === 0) {
      return res.status(404).json({
        error: `No cached issues found for repo "${repo}". Please run /scan first.`
      });
    }

    console.log(`Found ${issues.length} cached issues`);

    // Prepare issues for LLM (format them nicely)
    const issuesText = issues.map((issue, idx) => `
Issue #${idx + 1}
Title: ${issue.title}
Created: ${issue.created_at}
URL: ${issue.html_url}
Body: ${issue.body || 'No description provided'}
---
    `).join('\n');

    // Call Claude API
    console.log('Calling Claude API for analysis...');
    const message = await anthropic.messages.create({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 1000,
      messages: [
        {
          role: 'user',
          content: `Here are ${issues.length} open GitHub issues from the repository "${repo}":

${issuesText}

User's analysis request: ${prompt}

Please provide a thoughtful analysis based on these issues.`
        }
      ]
    });

    const analysis = message.content[0].text;
    console.log('Analysis complete');

    res.json({
      analysis
    });

  } catch (error) {
    console.error('Analysis error:', error.message);
    res.status(500).json({
      error: 'Failed to analyze issues',
      details: error.message
    });
  }
});

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
  console.log(`📡 Endpoints available:`);
  console.log(`   POST http://localhost:${PORT}/scan`);
  console.log(`   POST http://localhost:${PORT}/analyze`);
  console.log(`   GET  http://localhost:${PORT}/health`);
});
