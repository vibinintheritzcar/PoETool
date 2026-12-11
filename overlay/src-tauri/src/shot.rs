// The screenshot hotkey (D15, roadmap item 2): a picture of the screen the game is on, shrunk to a
// JPEG the AI can read cheaply, for the companion chat. Reading the screen is passive, like a
// recording app: nothing is sent to the game. The picture goes from the page straight to OpenRouter
// with the player's key, never to our server.

use base64::Engine;
use image::codecs::jpeg::JpegEncoder;
use image::imageops::FilterType;
use image::{DynamicImage, RgbImage, RgbaImage};

/// The longest side of the picture sent to the AI: enough to read item text and the UI.
pub const MAX_SIDE: u32 = 1600;
const QUALITY: u8 = 82;

/// What a capture gives the page: the picture, or a sentence on why there isn't one.
pub enum Shot {
    Picture(String),
    Problem(String),
}

/// Captures the monitor at this point (the cursor's, which is where the game is).
pub fn capture_at(x: i32, y: i32) -> Shot {
    let monitor = match xcap::Monitor::from_point(x, y) {
        Ok(m) => m,
        Err(e) => return Shot::Problem(format!("Couldn't find the screen to capture ({e}).")),
    };
    match monitor.capture_image() {
        Ok(img) => encode(&img),
        Err(e) => Shot::Problem(format!("Windows didn't let the overlay capture the screen ({e}).")),
    }
}

/// Shrinks, checks and encodes a capture as a `data:image/jpeg;base64,…` address.
pub fn encode(img: &RgbaImage) -> Shot {
    if looks_black(img) {
        return Shot::Problem(
            "The picture came out black. Path of Exile 2 in exclusive fullscreen can't be captured: in the game's Graphics options set Display mode to Windowed Fullscreen."
                .into(),
        );
    }
    let rgb: RgbImage = DynamicImage::ImageRgba8(img.clone()).to_rgb8();
    let (w, h) = rgb.dimensions();
    let scale = (MAX_SIDE as f32 / w.max(h) as f32).min(1.0);
    let rgb = if scale < 1.0 {
        image::imageops::resize(&rgb, ((w as f32 * scale).round() as u32).max(1), ((h as f32 * scale).round() as u32).max(1), FilterType::Triangle)
    } else {
        rgb
    };
    let mut bytes = Vec::new();
    if let Err(e) = JpegEncoder::new_with_quality(&mut bytes, QUALITY).encode_image(&rgb) {
        return Shot::Problem(format!("Couldn't save the picture ({e})."));
    }
    Shot::Picture(format!("data:image/jpeg;base64,{}", base64::engine::general_purpose::STANDARD.encode(bytes)))
}

/// A capture of a game the system can't see (exclusive fullscreen) comes back all black.
fn looks_black(img: &RgbaImage) -> bool {
    let (w, h) = img.dimensions();
    if w == 0 || h == 0 {
        return true;
    }
    // Sample a grid instead of every pixel: a 4K screen has 8 million.
    let step = ((w * h) as f32 / 40_000.0).sqrt().max(1.0) as u32;
    let mut bright = 0u32;
    let mut seen = 0u32;
    for y in (0..h).step_by(step as usize) {
        for x in (0..w).step_by(step as usize) {
            let p = img.get_pixel(x, y);
            seen += 1;
            if p[0] as u16 + p[1] as u16 + p[2] as u16 > 30 {
                bright += 1;
            }
        }
    }
    bright * 1000 < seen // under 0.1% of the samples show anything
}

#[cfg(test)]
mod tests {
    use super::*;
    use image::Rgba;

    fn shot(w: u32, h: u32, f: impl Fn(u32, u32) -> [u8; 4]) -> RgbaImage {
        RgbaImage::from_fn(w, h, |x, y| Rgba(f(x, y)))
    }

    #[test]
    fn a_black_capture_says_why() {
        match encode(&shot(800, 600, |_, _| [0, 0, 0, 255])) {
            Shot::Problem(why) => assert!(why.contains("Windowed Fullscreen")),
            Shot::Picture(_) => panic!("a black capture shouldn't go to the AI"),
        }
    }

    #[test]
    fn a_big_screen_is_shrunk_to_a_jpeg() {
        let img = shot(3840, 2160, |x, y| [(x % 256) as u8, (y % 256) as u8, 90, 255]);
        let Shot::Picture(url) = encode(&img) else { panic!("expected a picture") };
        assert!(url.starts_with("data:image/jpeg;base64,"));
        let bytes = base64::engine::general_purpose::STANDARD.decode(&url[23..]).unwrap();
        let back = image::load_from_memory(&bytes).unwrap();
        assert_eq!((back.width(), back.height()), (MAX_SIDE, 900));
        assert!(bytes.len() < 1_500_000, "small enough to send: {} bytes", bytes.len());
    }

    /// A real capture of the screen under the cursor, saved where EC_SHOT_OUT says. Run by hand:
    /// EC_SHOT_OUT=shot.jpg cargo test real_capture -- --ignored
    #[test]
    #[ignore]
    fn real_capture() {
        let (x, y) = crate::game::cursor().unwrap_or((0, 0));
        let started = std::time::Instant::now();
        match capture_at(x, y) {
            Shot::Picture(url) => {
                let bytes = base64::engine::general_purpose::STANDARD.decode(&url[23..]).unwrap();
                println!("captured {} KB in {} ms", bytes.len() / 1024, started.elapsed().as_millis());
                if let Ok(out) = std::env::var("EC_SHOT_OUT") {
                    std::fs::write(out, bytes).unwrap();
                }
            }
            Shot::Problem(why) => panic!("{why}"),
        }
    }

    #[test]
    fn a_dark_game_scene_still_counts() {
        // Mostly black with some UI: not refused.
        let img = shot(1920, 1080, |x, y| if y > 1000 || x < 40 { [180, 140, 60, 255] } else { [2, 2, 2, 255] });
        assert!(matches!(encode(&img), Shot::Picture(_)));
    }
}
