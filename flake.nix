{
  description = "Development shell for Simple PiP Helper Chrome extension";

  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";
  };

  outputs = {
    self,
    nixpkgs,
  }: let
    inherit (nixpkgs) lib;

    manifest = builtins.fromJSON (builtins.readFile ./manifest.json);
    pname = "simple-pip-helper";

    systems = [
      "x86_64-linux"
      "aarch64-linux"
      "x86_64-darwin"
      "aarch64-darwin"
    ];

    forAllSystems = lib.genAttrs systems;

    extensionFiles =
      [
        "manifest.json"
        "content.js"
        "service_worker.js"
        (manifest.action.default_popup or "popup.html")
        "popup.js"
        "LICENSE"
        "PRIVACY.md"
        "README.md"
      ]
      ++ builtins.attrValues manifest.icons;

    mkExtensionPackage = pkgs:
      pkgs.stdenvNoCC.mkDerivation {
        inherit pname;
        version = manifest.version;

        src = self;
        nativeBuildInputs = [pkgs.zip];

        installPhase =
          ''
            runHook preInstall

            extensionDir="$out/share/${pname}"
            mkdir -p "$extensionDir"

          ''
          + lib.concatMapStringsSep "\n" (file: ''
            install -Dm644 "${file}" "$extensionDir/${file}"
          '')
          extensionFiles
          + ''

            mkdir -p "$out/share/chrome-extensions"
            (cd "$extensionDir" && zip -X -q -r "$out/share/chrome-extensions/${pname}-${manifest.version}.zip" .)

            runHook postInstall
          '';

        meta = {
          description = manifest.description;
          homepage = "https://github.com/averagechris/pip-chrome-extension";
          license = lib.licenses.mit;
          platforms = lib.platforms.all;
        };
      };
  in {
    packages = forAllSystems (system: let
      pkgs = import nixpkgs {inherit system;};
      extension = mkExtensionPackage pkgs;
    in {
      inherit extension;
      default = extension;
    });

    devShells = forAllSystems (system: let
      pkgs = import nixpkgs {inherit system;};
    in {
      default = pkgs.mkShell {
        packages = with pkgs; [
          nodejs_26
          jq
          alejandra
          biome
          chromium
          playwright-test
          xvfb-run
          zip
        ];

        shellHook = ''
          echo "Simple PiP Helper dev shell"
          echo "Available checks: npm run check, npm test, jj lint"
          echo "Formatters: nix fmt, biome format"
        '';
      };
    });

    formatter = forAllSystems (system: let
      pkgs = import nixpkgs {inherit system;};
    in
      pkgs.writeShellApplication {
        name = "alejandra-quiet";
        runtimeInputs = [pkgs.alejandra];
        text = ''
          if [ "$#" -eq 0 ]; then
            set -- .
          fi

          exec alejandra --quiet "$@"
        '';
      });

    homeManagerModules = rec {
      simple-pip-helper = {
        config,
        lib,
        pkgs,
        ...
      }: let
        browserModule = defaultInstallPath: {
          enable = lib.mkEnableOption "Simple PiP Helper Chrome extension";

          package = lib.mkOption {
            type = lib.types.package;
            default = self.packages.${pkgs.stdenv.hostPlatform.system}.extension;
            defaultText = lib.literalExpression "inputs.pip-chrome-extension.packages.\${pkgs.stdenv.hostPlatform.system}.extension";
            description = "Package containing the unpacked extension and release zip.";
          };

          installPath = lib.mkOption {
            type = lib.types.str;
            default = defaultInstallPath;
            description = ''
              Path under XDG config home where the unpacked extension is linked.

              After enabling this option and rebuilding Home Manager, load the
              extension once from the browser UI with Developer mode → Load
              unpacked, selecting this path under `$XDG_CONFIG_HOME`. The
              browser should remember the stable symlink path for future Home
              Manager rebuilds.
            '';
          };
        };

        linkExtension = cfg:
          lib.mkIf cfg.enable {
            xdg.configFile.${cfg.installPath} = {
              source = "${cfg.package}/share/${pname}";
            };
          };
      in {
        options.programs = {
          chromium.extension-simple-pip-helper = browserModule "chromium/simple-pip-helper";
          ungoogled-chromium.extension-simple-pip-helper = browserModule "chromium/simple-pip-helper";
          helium.extension-simple-pip-helper = browserModule "net.imput.helium/simple-pip-helper";
        };

        config = lib.mkMerge [
          (linkExtension config.programs.chromium.extension-simple-pip-helper)
          (linkExtension config.programs.ungoogled-chromium.extension-simple-pip-helper)
          (linkExtension config.programs.helium.extension-simple-pip-helper)
        ];
      };
      default = simple-pip-helper;
    };
  };
}
