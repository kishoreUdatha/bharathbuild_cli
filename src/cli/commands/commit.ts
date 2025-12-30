/**
 * BharathBuild CLI - Smart Commit Command
 *
 * Generates commit messages by analyzing changes (like Claude Code)
 */

import { spawn } from 'child_process';
import { getClient } from '../../api/anthropic';
import { theme, printError, printSuccess, printInfo, printDivider } from '../ui/theme';
import { askPermission } from '../ui/input';

/**
 * Execute git command
 */
async function git(args: string[]): Promise<{ success: boolean; output: string }> {
  return new Promise((resolve) => {
    const proc = spawn('git', args, { cwd: process.cwd(), shell: true });
    let stdout = '';
    let stderr = '';

    proc.stdout.on('data', (d) => (stdout += d.toString()));
    proc.stderr.on('data', (d) => (stderr += d.toString()));
    proc.on('close', (code) => {
      resolve({ success: code === 0, output: stdout || stderr });
    });
  });
}

/**
 * Smart commit - analyzes changes and generates message
 */
export async function smartCommit(): Promise<void> {
  console.log();
  console.log(theme.brand('  Smart Commit'));
  printDivider();

  // Check for changes
  const status = await git(['status', '--porcelain']);
  if (!status.output.trim()) {
    printInfo('No changes to commit');
    return;
  }

  // Get diff
  const diff = await git(['diff', '--cached']);
  let diffContent = diff.output;

  // If nothing staged, show unstaged changes
  if (!diffContent.trim()) {
    const unstagedDiff = await git(['diff']);
    if (!unstagedDiff.output.trim()) {
      printInfo('No changes to commit');
      return;
    }

    console.log(theme.warning('  No staged changes. Stage all changes?'));
    const shouldStage = await askPermission('Stage all changes?');

    if (shouldStage) {
      await git(['add', '-A']);
      const newDiff = await git(['diff', '--cached']);
      diffContent = newDiff.output;
      printSuccess('Changes staged');
    } else {
      printInfo('Use "git add" to stage changes first');
      return;
    }
  }

  // Get recent commits for style reference
  const recentCommits = await git(['log', '--oneline', '-10']);

  // Show what will be committed
  const stagedFiles = await git(['diff', '--cached', '--name-only']);
  console.log();
  console.log(theme.highlight('  Files to commit:'));
  stagedFiles.output.trim().split('\n').forEach((f) => {
    console.log(theme.textDim(`    + ${f}`));
  });

  // Generate commit message using AI
  console.log();
  console.log(theme.textDim('  Analyzing changes...'));

  const client = getClient();

  const prompt = `Analyze this git diff and generate a commit message.

## Recent commit messages (for style reference):
${recentCommits.output}

## Changes to commit:
${diffContent.slice(0, 8000)}

## Instructions:
1. Follow the repository's commit message style if apparent
2. Use conventional commit format if no clear style: type(scope): description
3. Types: feat, fix, docs, style, refactor, test, chore, perf, ci, build
4. Keep the first line under 72 characters
5. Add a blank line and brief body if needed for complex changes
6. Focus on WHAT changed and WHY, not HOW

Return ONLY the commit message, nothing else.`;

  try {
    const response = await client.simpleChat(prompt);
    const commitMessage = response.trim();

    console.log();
    console.log(theme.highlight('  Generated message:'));
    console.log(theme.text(`  "${commitMessage}"`));
    console.log();

    // Ask for confirmation
    const confirmed = await askPermission('Create commit with this message?');

    if (confirmed) {
      // Create commit
      const commitResult = await git(['commit', '-m', commitMessage]);

      if (commitResult.success) {
        printSuccess('Commit created successfully!');
        console.log(theme.textDim(`  ${commitResult.output.trim().split('\n')[0]}`));
      } else {
        printError('Commit failed');
        console.log(theme.textDim(`  ${commitResult.output}`));
      }
    } else {
      // Ask if they want to edit
      console.log();
      printInfo('Commit cancelled. You can run "git commit" manually.');
    }
  } catch (error) {
    printError(`Failed to generate message: ${error instanceof Error ? error.message : error}`);
  }

  console.log();
}

/**
 * Commit, push, and create PR
 */
export async function commitPushPR(): Promise<void> {
  console.log();
  console.log(theme.brand('  Commit, Push & Create PR'));
  printDivider();

  // First, do smart commit
  const status = await git(['status', '--porcelain']);
  if (status.output.trim()) {
    await smartCommit();
  }

  // Check branch
  const branch = await git(['branch', '--show-current']);
  const branchName = branch.output.trim();

  if (branchName === 'main' || branchName === 'master') {
    printError('Cannot create PR from main/master branch');
    printInfo('Create a feature branch first: git checkout -b my-feature');
    return;
  }

  // Push to remote
  console.log();
  console.log(theme.textDim('  Pushing to remote...'));

  const push = await git(['push', '-u', 'origin', branchName]);
  if (!push.success && !push.output.includes('Everything up-to-date')) {
    if (push.output.includes('rejected')) {
      printError('Push rejected - try pulling first');
      return;
    }
  }

  printSuccess(`Pushed to origin/${branchName}`);

  // Create PR using gh CLI
  console.log();
  console.log(theme.textDim('  Creating pull request...'));

  // Get commits for PR description
  const commits = await git(['log', 'main..HEAD', '--oneline']);
  const diff = await git(['diff', 'main...HEAD', '--stat']);

  // Generate PR description
  const client = getClient();

  const prPrompt = `Generate a pull request title and description.

## Commits in this PR:
${commits.output}

## Changes summary:
${diff.output}

## Instructions:
1. Title: Brief, descriptive (max 72 chars)
2. Description: Use this format:
   ## Summary
   - Brief bullet points of changes

   ## Test Plan
   - How to test these changes

Return as JSON: {"title": "...", "body": "..."}`;

  try {
    const response = await client.simpleChat(prPrompt);

    // Parse JSON from response
    const jsonMatch = response.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      throw new Error('Could not parse PR details');
    }

    const prDetails = JSON.parse(jsonMatch[0]);

    console.log();
    console.log(theme.highlight('  PR Title:') + ` ${prDetails.title}`);
    console.log();
    console.log(theme.highlight('  Description:'));
    console.log(theme.textDim(`  ${prDetails.body.slice(0, 200)}...`));
    console.log();

    const confirmed = await askPermission('Create this pull request?');

    if (confirmed) {
      // Use gh CLI to create PR
      const createPR = await new Promise<{ success: boolean; output: string }>((resolve) => {
        const proc = spawn(
          'gh',
          ['pr', 'create', '--title', prDetails.title, '--body', prDetails.body],
          { cwd: process.cwd(), shell: true }
        );

        let output = '';
        proc.stdout.on('data', (d) => (output += d.toString()));
        proc.stderr.on('data', (d) => (output += d.toString()));
        proc.on('close', (code) => resolve({ success: code === 0, output }));
      });

      if (createPR.success) {
        printSuccess('Pull request created!');
        // Extract PR URL
        const urlMatch = createPR.output.match(/https:\/\/github\.com\S+/);
        if (urlMatch) {
          console.log(theme.highlight(`  ${urlMatch[0]}`));
        }
      } else {
        printError('Failed to create PR');
        console.log(theme.textDim(`  ${createPR.output}`));
        printInfo('Make sure GitHub CLI is installed: https://cli.github.com');
      }
    } else {
      printInfo('PR creation cancelled');
    }
  } catch (error) {
    printError(`Failed: ${error instanceof Error ? error.message : error}`);
  }

  console.log();
}
