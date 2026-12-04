use std::fs::{self, OpenOptions};
use std::io;
use std::path::Path;

pub(crate) fn claim_default(config_dir: &Path, window_state_file: &str) -> io::Result<bool> {
    fs::create_dir_all(config_dir)?;
    match OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(config_dir.join("autostart-initialized"))
    {
        // A saved window state identifies an existing installation. Keep its OS setting.
        Ok(_) => Ok(!config_dir.join(window_state_file).try_exists()?),
        Err(err) if err.kind() == io::ErrorKind::AlreadyExists => Ok(false),
        Err(err) => Err(err),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_fresh_install_gets_the_default_once() -> io::Result<()> {
        let dir = std::env::temp_dir().join(format!(
            "ember-autostart-{}-{:?}",
            std::process::id(),
            std::thread::current().id()
        ));
        let fresh = dir.join("fresh");
        let existing = dir.join("existing");
        let state = "window-state.json";
        assert!(claim_default(&fresh, state)?);
        assert!(!claim_default(&fresh, state)?);
        fs::create_dir_all(&existing)?;
        fs::write(existing.join(state), "{}")?;
        assert!(!claim_default(&existing, state)?);
        assert!(existing.join("autostart-initialized").exists());
        fs::remove_dir_all(dir)
    }
}
