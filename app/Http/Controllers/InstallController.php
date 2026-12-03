<?php

namespace App\Http\Controllers;

use BaconQrCode\Renderer\Color\Rgb;
use BaconQrCode\Renderer\Image\SvgImageBackEnd;
use BaconQrCode\Renderer\ImageRenderer;
use BaconQrCode\Renderer\RendererStyle\Fill;
use BaconQrCode\Renderer\RendererStyle\RendererStyle;
use BaconQrCode\Writer;
use Illuminate\Http\Response;

/**
 * The app's address as a QR code, for the install guide.
 *
 * The guide is most often first read on a laptop, where nothing can be
 * installed onto a phone; pointing the phone's camera at this opens the app
 * there, and the steps can be followed on the phone itself.
 */
class InstallController extends Controller
{
    public function __invoke(): Response
    {
        $svg = (new Writer(new ImageRenderer(
            new RendererStyle(176, 0, null, null, Fill::uniformColor(new Rgb(255, 255, 255), new Rgb(16, 26, 23))),
            new SvgImageBackEnd,
        )))->writeString(url('/'));

        return response($svg, 200, [
            'Content-Type' => 'image/svg+xml',
            'Cache-Control' => 'private, max-age=86400',
        ]);
    }
}
