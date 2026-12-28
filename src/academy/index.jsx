/**
 * TinyCodeCamp editor page. Copyright (C) 2026 TinyCodeCamp. GPL-3.0.
 */
import '../playground/import-first';

import React from 'react';
import {compose} from 'redux';
import render from '../playground/app-target';
import AppStateHOC from '../lib/app-state-hoc.jsx';
import ErrorBoundaryHOC from '../lib/error-boundary-hoc.jsx';
import GUI from '../containers/gui.jsx';
import {lockedSecurityManager} from './extensions';
import bridge from './bridge';
import {fitStage} from './layout';
import MobileNav from './mobile-nav.jsx';
import TouchKeys from './touch-keys.jsx';
import FileBar from './file-bar.jsx';
import {isPlay, isStandalone} from './standalone';
import './academy.css';

document.documentElement.dataset.mode = isPlay ? 'play' : 'edit';
document.documentElement.classList.toggle('academy-standalone', isStandalone);
fitStage(null);

class Academy extends React.Component {
    constructor (props) {
        super(props);
        this.handleVm = this.handleVm.bind(this);
    }
    handleVm (vm) {
        bridge.start(vm, window.ReduxStore);
        window.addEventListener('resize', () => fitStage(window.ReduxStore));
    }
    render () {
        return (
            <React.Fragment>
                <GUI
                    basePath={process.env.ROOT}
                    canChangeLanguage={false}
                    canChangeTheme={false}
                    canManageFiles={false}
                    canSave={false}
                    canUseCloud={false}
                    menuBar={isStandalone ? <FileBar /> : null}
                    projectId="0"
                    securityManager={lockedSecurityManager}
                    onVmInit={this.handleVm}
                />
                {isPlay ? null : <MobileNav />}
                <TouchKeys />
                {isPlay || isStandalone ? null : (
                    <a
                        className="academy-source"
                        href="source.html"
                        rel="noreferrer"
                        target="_blank"
                    >{'Open source'}</a>
                )}
            </React.Fragment>
        );
    }
}

const Wrapped = compose(
    AppStateHOC,
    ErrorBoundaryHOC('TinyCodeCamp editor')
)(Academy);

render(
    <Wrapped
        isEmbedded={isPlay}
        isPlayerOnly={isPlay}
    />
);
