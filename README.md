# twotime

Sync timesheets between Harvest and Targetprocess

## Installation

twotime requires Node.js 24.22.1 or a later 24.x, or Node.js 26.12.1 or later, and is installed with [pnpm](https://pnpm.io/installation).

Note that the old, public package (v2.0.0) is deprecated and will be removed at some point. _Do not use this version_.

### Install from a GitHub release

Every release has the package attached to it as a tarball, and pnpm can install straight from its URL:

```bash
pnpm add -g https://github.com/NewOrbit/twotime/releases/download/v<version>/neworbit-twotime-<version>.tgz
```

Rather than filling in the version yourself, copy the exact command from the `Install or upgrade` section of the [latest release](https://github.com/NewOrbit/twotime/releases/latest). This is the simplest route: it needs no access to the NewOrbit feed and no `.npmrc`.

To upgrade, run the same command again with the URL of the newer version. It replaces the version you have installed.

### Install from the NewOrbit feed

twotime is also published to the NewOrbit Azure Artifacts feed, so you can install it by package name instead. This needs access to that feed and an `.npmrc` that points `@neworbit` at it.

If necessary, set up access to the NewOrbit DevOps artefacts by following the `Connect to a feed` procedure in [Get started with npm packages in Azure Artifacts](https://learn.microsoft.com/en-us/azure/devops/artifacts/get-started-npm?view=azure-devops). A few things in addition to that page:

1. Install the package `vsts-npm-auth` first, by using `pnpm add -g vsts-npm-auth`.
2. Your `.npmrc` file needs to have these entries. pnpm reads registry and authentication settings from `.npmrc`, the same as npm does:

    ```ini
    registry=https://registry.npmjs.org/
    @neworbit:registry=https://pkgs.dev.azure.com/neworbit/_packaging/NewOrbit/npm/registry/
    ```

3. If `vsts-npm-auth -config .npmrc` doesn't work, try `pnpm dlx vsts-npm-auth -config .npmrc`.
4. If that command fails with a "Couldn't get an authentication token" message, try adding `-F` to the end of the command to force it.
    - This can also happen if you already have an expired auth token in `.npmrc`. Clear the contents of the file down to just the two lines above, then run the `vsts-npm-auth` command again.

With that in place, install with:

```bash
pnpm add -g @neworbit/twotime
```

Upgrade later with `pnpm update -g @neworbit/twotime`.

### Upgrading from an npm install

Versions before 4.0.0 were installed with npm, and pnpm cannot remove those. Run `npm uninstall -g @neworbit/twotime` (v3) or `npm uninstall -g twotime` (v2) before you install, or you will end up with two `twotime` commands on your PATH.

Coming from v2, finish any timers started with it first: newer versions cannot finish timers from previous days that v2 started, and you would have to fix them up by hand in Harvest and Targetprocess.

## Setup

Once installed, you need to authenticate against Harvest and Targetprocess.

```bash
twotime auth
```

You will need:

- Harvest [personal access token](https://id.getharvest.com/developers) and account ID
- Targetprocess [personal access token](https://neworbit.tpondemand.com/RestUI/Board.aspx#page=settings/authAndSecurity/personalAccessTokensTab)

### Windows and WSL

If you're using Windows and WSL, you may wish to be able to use twotime in either environment. To avoid having two separate authentication configurations you can symlink the configuration files.

<details>
    <summary>Windows and WSL example</summary>
<br/>
    Assuming you've already installed and authenticated your Windows installation of twotime, then head to WSL:

1. Install `twotime` in WSL, with the same command you used on Windows. Copy it from the `Install or upgrade` section of the [latest release](https://github.com/NewOrbit/twotime/releases/latest).

2. symlink the configs, substituting `USER_NAME` with the value from `%USERNAME%` in your Windows environment

    ```bash
    $ mkdir -p ~/.config/configstore
    $ ln -s /mnt/c/Users/USER_NAME/.config/configstore/twotime.json ~/.config/configstore/twotime.json
    $ twotime list
    [INFO] Getting config from /home/JohnDoe/.config/configstore/twotime.json
    ╔═══════════════╤══════════════════════════╤═════════════╤════════╗
    ║  Entity Type  │  Title                   │    Hours    │ Status ║
    ```

</details>

## Usage

Please ensure you've authenticated (see [Setup](#setup)) before using `twotime`.

### Time tracking

- Use `twotime start` to start a timer
- Use `twotime finish` to finish a timer
- Use `twotime pause` to pause the currently running timer
- Use `twotime resume` to resume a paused timer

### List your timesheet

Use `twotime list` to see a summary of a day's timesheet.

### Past timers

Most commands can be used with past timesheets. You can provide a `--date` option (or `-d` for short):

```bash
twotime start --date 2018-10-20
```

Also you can use an offset with `--offset` (or `-o` for short) for the number of days in the past. For example an offset of 1 is yesterday:

```bash
twotime start -o 1
```

### Finish all

Provide the `--all` option to finish all of a day's timers at once.

### Targetprocess Shortcut

Use the `--tp` option to start a timer without prompting for a Targetprocess ID:

```bash
twotime start --tp 12345
```

### Short forms

Every command and every option has a short form, so `twotime start --tp 12345 --project Acme --notes "Login form"` can be typed as:

```bash
twotime s -t 12345 -p Acme -m "Login form"
```

| Command    | Short |
| ---------- | ----- |
| `start`    | `s`   |
| `finish`   | `f`   |
| `resume`   | `r`   |
| `pause`    | `p`   |
| `list`     | `l`   |
| `projects` | `pr`  |
| `auth`     | `a`   |

| Option        | Short | Commands                    |
| ------------- | ----- | --------------------------- |
| `--date`      | `-d`  | `start`, `finish`, `list`   |
| `--offset`    | `-o`  | `start`, `finish`, `list`   |
| `--tp`        | `-t`  | `start`, `finish`, `resume` |
| `--project`   | `-p`  | `start`                     |
| `--task`      | `-k`  | `start`                     |
| `--notes`     | `-m`  | `start`                     |
| `--hours`     | `-H`  | `start`                     |
| `--stopped`   | `-s`  | `start`                     |
| `--yes`       | `-y`  | `start`                     |
| `--all`       | `-a`  | `finish`                    |
| `--entry`     | `-e`  | `finish`, `resume`          |
| `--remaining` | `-r`  | `finish`                    |
| `--json`      | `-j`  | `list`, `projects`          |
| `--no-input`  | `-n`  | all except `auth`           |

Three options do not get their first letter, because it was taken: `-k` for `--task` (`-t` is `--tp`), `-m` for `--notes` (`-n` is `--no-input`) and a capital `-H` for `--hours` (`-h` is help). `projects` is `pr` because `p` is `pause`.

### Scripts and agents

Everything twotime asks at a prompt can be given as a flag instead, so a script or an AI agent can drive it. The one exception is `twotime auth`, which you run once yourself. When there is no terminal to prompt on, or when you pass `--no-input`, twotime never asks: it works from the flags and fails with a message naming whatever is missing.

```bash
twotime projects --json
twotime start --tp 12345 --project "Acme Portal" --notes "Login form"
twotime list --json
twotime finish --tp 12345 --remaining 1:30
```

- `start` needs `--project`. `--task` falls back to `Development`, or to `Dev Management Time` when there is no `--tp`. `--notes` and `--hours` are optional, and `--hours 1:30 --stopped` records time already spent without leaving the timer running.
- `--project` and `--task` take a name, part of a name, or an id from `twotime projects`. Text that fits more than one is refused, with the candidates listed. `twotime list --json` shows the project and task of every entry in the same form, which is the quickest way to book against what you used before.
- `finish` and `resume` need the timer named, with `--entry <id>` (the Harvest entry id from `twotime list --json`) or `--tp <id>`.
- `finish` needs `--remaining` for a timer linked to Targetprocess. There is no default for it, the same as at the prompt, so `finish --all` only works when none of the day's timers needs one.
- `list --json` and `projects --json` write JSON to stdout and nothing else.
- A command that fails exits with code 1 and says why on stderr, where warnings go too. Having nothing to do, such as `pause` with no timer running, is not a failure.
- `--no-input` is accepted by every command except `auth`, so it is safe to pass always.

The flags work in a terminal too: twotime then asks only for what the flags left out, and `start --yes` skips the confirmation.

### Issue time entries

When a time entry for a TargetProcess `Issue` is finished, time is booked on the relevant TargetProcess entity based on the value of custom field `IssueTime to` on the TargetProcess project. Values for this custom field can be as below:

- `User story` - Issue time is booked on the user story. If the issue is not attached to a user story, no time is booked on TargetProcess.
- `Issue` - Issue time is booked to the issue.
- `none` - No issue time is booked on TargetProcess.

### Task time entries

When a time entry for a TargetProcess `Task` is finished, if the time remaining on the task is 0, then it is moved to `Done` state.

## License

(Original public package: Made with :sparkling_heart: by [NewOrbit](https://www.neworbit.co.uk/) in Oxfordshire, and licensed under the [MIT Licence](LICENSE))
