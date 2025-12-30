/**
 * BharathBuild CLI - Git Integration Commands
 *
 * Smart git commands like Claude Code
 */

import { spawn } from 'child_process';
import { theme, printError, printSuccess, printInfo, printDivider } from '../ui/theme';
import { askPermission } from '../ui/input';

/**
 * Execute a git command and return output
 */
async function execGit(args: string[]): Promise<{ success: boolean; output: string }> {
  return new Promise((resolve) => {
    const proc = spawn('git', args, {
      cwd: process.cwd(),
      shell: true,
    });

    let stdout = '';
    let stderr = '';

    proc.stdout.on('data', (data) => {
      stdout += data.toString();
    });

    proc.stderr.on('data', (data) => {
      stderr += data.toString();
    });

    proc.on('close', (code) => {
      resolve({
        success: code === 0,
        output: stdout || stderr,
      });
    });
  });
}

/**
 * Get current git status
 */
export async function getGitStatus(): Promise<{
  branch: string | null;
  staged: string[];
  unstaged: string[];
  untracked: string[];
}> {
  const result = {
    branch: null as string | null,
    staged: [] as string[],
    unstaged: [] as string[],
    untracked: [] as string[],
  };

  // Get branch
  const branchResult = await execGit(['branch', '--show-current']);
  if (branchResult.success) {
    result.branch = branchResult.output.trim();
  }

  // Get status
  const statusResult = await execGit(['status', '--porcelain']);
  if (statusResult.success) {
    const lines = statusResult.output.trim().split('\n').filter(Boolean);
    for (const line of lines) {
      const status = line.slice(0, 2);
      const file = line.slice(3);

      if (status[0] !== ' ' && status[0] !== '?') {
        result.staged.push(file);
      }
      if (status[1] !== ' ' && status[1] !== '?') {
        result.unstaged.push(file);
      }
      if (status === '??') {
        result.untracked.push(file);
      }
    }
  }

  return result;
}

/**
 * Show git status in Claude Code style
 */
export async function showGitStatus(): Promise<void> {
  const status = await getGitStatus();

  console.log();
  console.log(theme.brand('  Git Status'));
  console.log();

  if (status.branch) {
    console.log(`  ${theme.highlight('Branch:')} ${status.branch}`);
  }

  if (status.staged.length > 0) {
    console.log();
    console.log(theme.success('  Staged:'));
    status.staged.forEach((f) => console.log(theme.textDim(`    + ${f}`)));
  }

  if (status.unstaged.length > 0) {
    console.log();
    console.log(theme.warning('  Modified:'));
    status.unstaged.forEach((f) => console.log(theme.textDim(`    ~ ${f}`)));
  }

  if (status.untracked.length > 0) {
    console.log();
    console.log(theme.textDim('  Untracked:'));
    status.untracked.forEach((f) => console.log(theme.textDim(`    ? ${f}`)));
  }

  if (
    status.staged.length === 0 &&
    status.unstaged.length === 0 &&
    status.untracked.length === 0
  ) {
    console.log(theme.textDim('  Working tree clean'));
  }

  console.log();
}

/**
 * Smart commit with AI-generated message
 */
export async function smartCommit(
  generateMessage: (diff: string) => Promise<string>
): Promise<void> {
  const status = await getGitStatus();

  if (status.staged.length === 0 && status.unstaged.length === 0) {
    printInfo('No changes to commit');
    return;
  }

  console.log();
  console.log(theme.brand('  Smart Commit'));
  printDivider();

  // Show what will be committed
  if (status.staged.length > 0) {
    console.log(theme.success('  Staged changes:'));
    status.staged.forEach((f) => console.log(theme.textDim(`    ${f}`)));
  }

  if (status.unstaged.length > 0) {
    console.log();
    console.log(theme.warning('  Unstaged changes (will be added):'));
    status.unstaged.forEach((f) => console.log(theme.textDim(`    ${f}`)));

    // Ask to stage all
    const shouldStage = await askPermission('Stage all changes?');
    if (shouldStage) {
      await execGit(['add', '-A']);
      printSuccess('All changes staged');
    } else {
      printInfo('Only committing staged changes');
    }
  }

  // Get diff for AI
  const diffResult = await execGit(['diff', '--cached']);
  const diff = diffResult.output || '';

  if (!diff) {
    printError('No staged changes to commit');
    return;
  }

  // Generate commit message
  console.log();
  console.log(theme.textDim('  Generating commit message...'));

  const message = await generateMessage(diff);

  console.log();
  console.log(theme.highlight('  Suggested message:'));
  console.log(theme.text(`  "${message}"`));
  console.log();

  const confirmed = await askPermission('Create commit with this message?');

  if (confirmed) {
    const commitResult = await execGit(['commit', '-m', message]);
    if (commitResult.success) {
      printSuccess('Commit created successfully');
      console.log(theme.textDim(`  ${commitResult.output.trim()}`));
    } else {
      printError('Commit failed');
      console.log(theme.textDim(`  ${commitResult.output}`));
    }
  } else {
    printInfo('Commit cancelled');
  }
}

/**
 * Create a pull request
 */
export async function createPullRequest(
  generateDescription: (commits: string, diff: string) => Promise<{ title: string; body: string }>
): Promise<void> {
  console.log();
  console.log(theme.brand('  Create Pull Request'));
  printDivider();

  // Check if we're on a branch
  const status = await getGitStatus();
  if (!status.branch || status.branch === 'main' || status.branch === 'master') {
    printError('Cannot create PR from main/master branch');
    printInfo('Create a feature branch first: git checkout -b my-feature');
    return;
  }

  // Get commits
  const commitsResult = await execGit(['log', 'main..HEAD', '--oneline']);
  const commits = commitsResult.output || '';

  if (!commits) {
    printError('No commits to create PR from');
    return;
  }

  // Get diff
  const diffResult = await execGit(['diff', 'main...HEAD']);
  const diff = diffResult.output || '';

  console.log(theme.highlight('  Commits in this PR:'));
  console.log(theme.textDim(`  ${commits.trim().split('\n').length} commit(s)`));
  console.log();

  // Generate PR description
  console.log(theme.textDim('  Generating PR description...'));

  const { title, body } = await generateDescription(commits, diff);

  console.log();
  console.log(theme.highlight('  Title:') + ` ${title}`);
  console.log();
  console.log(theme.highlight('  Description:'));
  console.log(theme.textDim(`  ${body.slice(0, 200)}...`));
  console.log();

  const confirmed = await askPermission('Create this pull request?');

  if (confirmed) {
    // Check if gh CLI is available
    const ghResult = await execGit(['--version']);

    // Use gh CLI to create PR
    const createResult = await new Promise<{ success: boolean; output: string }>((resolve) => {
      const proc = spawn('gh', ['pr', 'create', '--title', title, '--body', body], {
        cwd: process.cwd(),
        shell: true,
      });

      let output = '';
      proc.stdout.on('data', (data) => (output += data));
      proc.stderr.on('data', (data) => (output += data));
      proc.on('close', (code) => resolve({ success: code === 0, output }));
    });

    if (createResult.success) {
      printSuccess('Pull request created!');
      console.log(theme.textDim(`  ${createResult.output.trim()}`));
    } else {
      printError('Failed to create PR');
      console.log(theme.textDim(`  ${createResult.output}`));
      printInfo('Make sure you have the GitHub CLI installed: https://cli.github.com');
    }
  } else {
    printInfo('PR creation cancelled');
  }
}

/**
 * Show recent commits
 */
export async function showRecentCommits(count: number = 5): Promise<void> {
  const result = await execGit(['log', `--oneline`, `-${count}`]);

  console.log();
  console.log(theme.brand('  Recent Commits'));
  console.log();

  if (result.success && result.output) {
    result.output.trim().split('\n').forEach((line) => {
      const [hash, ...msg] = line.split(' ');
      console.log(`  ${theme.secondary(hash)} ${theme.text(msg.join(' '))}`);
    });
  } else {
    printInfo('No commits found');
  }

  console.log();
}
